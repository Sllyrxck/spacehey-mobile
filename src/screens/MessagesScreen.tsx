import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView, WebViewMessageEvent, WebViewNavigation, WebViewProps } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { SPACEHEY_URLS } from '../constants/spacehey';
import { useAppSettings } from '../context/AppSettingsContext';
import {
  fetchOnlineFriends,
  fetchPartnerPresence,
  PartnerPresence,
  SpaceHeyPerson,
} from '../services/spaceheyApi';

const TypedWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

interface MessagesScreenProps {
  sessionVersion: number;
  isActive: boolean;
  onRequestLogin: () => void;
  onOpenProfile: (userId: string) => void;
  onIncomingMessage?: (sender: string, preview: string) => void;
}

interface ImChatSummary {
  index: number;
  name: string;
  avatar?: string;
  subtitle?: string;
  unread?: boolean;
  isOnline?: boolean;
}

interface ImBubble {
  id: string;
  text: string;
  isMine: boolean;
  time?: string;
}

interface ImBridgeState {
  type: 'IM_SYNC';
  view: 'inbox' | 'chat' | 'login' | 'loading';
  meName: string;
  meAvatar?: string;
  meStatus: string;
  activeFilter: 'all' | 'favs';
  chats: ImChatSummary[];
  chatPartnerName: string;
  chatPartnerAvatar?: string;
  messages: ImBubble[];
}

/**
 * Headless DOM bridge running inside hidden im.spacehey.com WebView.
 * Extracts real SpaceHey IM chats, status, and messages, and executes
 * native commands (open chat, send message, update status, switch filter).
 */
const HEADLESS_IM_BRIDGE_SCRIPT = `
(function() {
  if (window.__shImInterval) clearInterval(window.__shImInterval);
  if (window.__shImObserver) window.__shImObserver.disconnect();

  // Intercept browser Web Notifications fired by im.spacehey.com and forward to React Native
  if (!window.__shNotifPatched) {
    window.__shNotifPatched = true;
    try {
      var NativeNotif = window.Notification;
      var PatchedNotif = function(title, options) {
        try {
          if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'IM_WEB_NOTIF',
              title: String(title || 'SpaceHey Mesaj'),
              body: String((options && options.body) || 'Yeni bir mesajın var')
            }));
          }
        } catch (e) {}
        if (typeof NativeNotif === 'function') {
          try { return new NativeNotif(title, options); } catch (e) {}
        }
      };
      PatchedNotif.permission = 'granted';
      PatchedNotif.requestPermission = function(cb) {
        if (typeof cb === 'function') cb('granted');
        return Promise.resolve('granted');
      };
      window.Notification = PatchedNotif;
    } catch (e) {}
  }

  function textOf(el) {
    return el ? (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim() : '';
  }

  function isVisible(el) {
    if (!el) return false;
    var cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    var r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && r.right > 0 && r.left < (window.innerWidth || 400);
  }

  function findBackButton() {
    var btns = document.querySelectorAll('button, a, div[role="button"]');
    for (var i = 0; i < btns.length; i++) {
      var el = btns[i];
      if (!isVisible(el)) continue;
      var t = textOf(el);
      if (t.toLowerCase().indexOf('spacehey') !== -1 || t.toLowerCase().indexOf('logout') !== -1) continue;
      var r = el.getBoundingClientRect();
      if (r.top >= 0 && r.top < 110 && r.left >= 0 && r.left < 95 && r.width >= 20 && r.width <= 80 && r.height >= 20 && r.height <= 80) {
        return el;
      }
      if (t === '«' || t === '<<' || t === '<') return el;
    }
    return null;
  }

  function findChatInput() {
    var inputs = document.querySelectorAll('textarea, input[type="text"]:not([name="q"]), input:not([type]), [contenteditable="true"]');
    var best = null;
    var bestTop = -1;
    for (var i = 0; i < inputs.length; i++) {
      if (!isVisible(inputs[i])) continue;
      var r = inputs[i].getBoundingClientRect();
      if (r.top > (window.innerHeight || 700) * 0.45 && r.top > bestTop) {
        best = inputs[i];
        bestTop = r.top;
      }
    }
    return best;
  }

  function findSendButton(inp) {
    var winW = window.innerWidth || 390;
    var winH = window.innerHeight || 760;
    // 1. Inside same form or direct parent wrapper of input
    var form = inp && inp.closest('form');
    if (form) {
      var fb = form.querySelector('button[type="submit"], input[type="submit"], button');
      if (fb && isVisible(fb)) return fb;
    }
    var parent = inp && inp.parentElement;
    if (parent) {
      var pb = parent.querySelector('button, [role="button"], a');
      if (pb && isVisible(pb)) return pb;
      if (parent.parentElement) {
        var ppb = parent.parentElement.querySelector('button, [role="button"]');
        if (ppb && isVisible(ppb)) return ppb;
      }
    }
    // 2. Any visible button near bottom-right corner (SpaceHey IM blue plane button)
    var allBtns = document.querySelectorAll('button, [role="button"], input[type="submit"]');
    var bestBtn = null;
    var bestScore = -1;
    for (var i = 0; i < allBtns.length; i++) {
      var b = allBtns[i];
      if (!isVisible(b)) continue;
      var r = b.getBoundingClientRect();
      if (r.top > winH * 0.6 && r.left > winW * 0.55) {
        var score = r.top + r.left;
        if (score > bestScore) {
          bestScore = score;
          bestBtn = b;
        }
      }
    }
    return bestBtn;
  }

  function getChatRows() {
    var rows = [];
    var candidates = document.querySelectorAll('li, a, div');
    var seenNames = {};
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      var img = el.querySelector('img');
      if (!img) continue;
      var rect = el.getBoundingClientRect();
      if (rect.height < 42 || rect.height > 115 || rect.width < 180) continue;
      // Exclude header/profile row (which is near top and contains our own name or '+')
      if (rect.top < 110) continue;
      var rawText = textOf(el).replace(/»/g, '').trim();
      if (!rawText || rawText.length > 140) continue;
      if (rawText.toLowerCase().indexOf('back to spacehey') !== -1) continue;
      // Must be a leaf-ish row (not containing multiple images)
      if (el.querySelectorAll('img').length > 2) continue;

      var lines = (el.innerText || '').split('\\n').map(function(s) { return s.replace(/»/g, '').trim(); }).filter(Boolean);
      var name = lines[0] || rawText;
      var subtitle = lines.length > 1 ? lines.slice(1).join(' • ') : '';
      if (!name || seenNames[name]) continue;
      seenNames[name] = true;
      // Detect real online status & unread indicator inside the chat row
      var rowHtml = (el.innerHTML || '').toLowerCase();
      var isOnline = rowHtml.indexOf('online') !== -1 || !!el.querySelector('.online, [class*="online"], [style*="green"], [style*="#22c55e"], [style*="#34d399"]');
      var isUnread =
        rowHtml.indexOf('unread') !== -1 ||
        !!el.querySelector('.unread, [class*="unread"], [class*="badge"], .new-message, b, strong') ||
        (parseInt(window.getComputedStyle(el).fontWeight || '400', 10) >= 600);
      rows.push({ el: el, name: name, avatar: img.src || '', subtitle: subtitle, isOnline: isOnline, unread: isUnread });
    }
    return rows;
  }

  function scrapeState() {
    try {
      var href = (window.location.href || '').toLowerCase();
      if (href.indexOf('spacehey.com/login') !== -1) {
        send({ type: 'IM_SYNC', view: 'login', meName: '', meStatus: '', activeFilter: 'all', chats: [], chatPartnerName: '', messages: [] });
        return;
      }

      var chatInputEl = findChatInput();
      var allChatsBtn = null;
      var btns = document.querySelectorAll('button, a, div');
      for (var b = 0; b < btns.length; b++) {
        if (!isVisible(btns[b])) continue;
        var bt = textOf(btns[b]);
        if (bt === 'All Chats') {
          allChatsBtn = btns[b];
          break;
        }
      }

      var isChatView = !!chatInputEl || (!allChatsBtn && !!window.__shForceChat);

      if (isChatView) {
        // Scrape chat partner header
        var partnerName = '';
        var partnerAvatar = '';
        var headerImgs = document.querySelectorAll('img');
        for (var h = 0; h < headerImgs.length; h++) {
          var hr = headerImgs[h].getBoundingClientRect();
          if (hr.top >= 0 && hr.top < 140 && hr.width >= 24 && hr.width <= 85) {
            partnerAvatar = headerImgs[h].src || '';
            var parentRow = headerImgs[h].parentElement;
            if (parentRow) {
              partnerName = textOf(parentRow).replace(/«|<<|</g, '').trim();
            }
            break;
          }
        }

        // Scrape message bubbles reliably
        var messages = [];
        var seenKey = {};
        var allEls = document.querySelectorAll('div, p, li, span');
        var winW = window.innerWidth || 380;
        var winH = window.innerHeight || 760;
        var rawItems = [];

        for (var m = 0; m < allEls.length; m++) {
          var node = allEls[m];
          if (!isVisible(node)) continue;
          if (node.querySelector('input, textarea, button, img, svg')) continue;
          // Skip container divs that wrap multiple block children
          if (node.querySelectorAll('div, p, li').length > 0) continue;

          var txt = textOf(node);
          if (!txt || txt.length > 1500) continue;
          if (txt === partnerName || txt === window.__shSelectedPartner) continue;
          if (txt.toLowerCase().indexOf('back to spacehey') !== -1 || txt.toLowerCase() === 'logout') continue;

          var r = node.getBoundingClientRect();
          if (r.top < 50 || r.bottom > winH - 52 || r.height < 12 || r.width < 8) continue;

          var key = Math.round(r.top / 4) + '|' + txt;
          if (seenKey[key]) continue;
          seenKey[key] = true;

          var isTime = /(?:ago|just now|seconds?|minutes?|hours?|days?|yesterday|today|\\d{1,2}:\\d{2})/i.test(txt) && txt.length < 32;
          var centerX = r.left + r.width / 2;
          var isMine = centerX > winW * 0.52 || r.left > winW * 0.34;
          rawItems.push({ top: r.top, text: txt, isMine: isMine, isTime: isTime });
        }

        rawItems.sort(function(a, b) { return a.top - b.top; });
        for (var ri = 0; ri < rawItems.length; ri++) {
          var it = rawItems[ri];
          if (it.isTime) {
            if (messages.length > 0 && !messages[messages.length - 1].time) {
              messages[messages.length - 1].time = it.text;
            }
          } else {
            messages.push({
              id: 'm-' + messages.length + '-' + Math.round(it.top),
              text: it.text,
              isMine: it.isMine,
              time: ''
            });
          }
        }

        send({
          type: 'IM_SYNC',
          view: 'chat',
          meName: window.__shMeName || '',
          meAvatar: window.__shMeAvatar || '',
          meStatus: window.__shMeStatus || '',
          activeFilter: window.__shFilter || 'all',
          chats: window.__shLastChats || [],
          chatPartnerName: partnerName || window.__shSelectedPartner || 'Sohbet',
          chatPartnerAvatar: partnerAvatar || window.__shSelectedAvatar || '',
          messages: messages
        });
        return;
      }

      // Inbox view
      var meName = '';
      var meAvatar = '';
      var meStatus = '';

      var imgs = document.querySelectorAll('img');
      for (var k = 0; k < imgs.length; k++) {
        var ir = imgs[k].getBoundingClientRect();
        if (ir.top >= 15 && ir.top < 125 && ir.width >= 30 && ir.width <= 90) {
          meAvatar = imgs[k].src || '';
          var p = imgs[k].parentElement;
          if (p) {
            meName = textOf(p).replace(/\\+/g, '').trim();
          }
          break;
        }
      }

      // Find status box text
      var statusCandidates = document.querySelectorAll('div, p, span, input');
      for (var s = 0; s < statusCandidates.length; s++) {
        var sr = statusCandidates[s].getBoundingClientRect();
        if (sr.top > 70 && sr.top < 240 && sr.width > 160 && sr.height >= 24 && sr.height <= 80) {
          var st = statusCandidates[s].tagName === 'INPUT' ? statusCandidates[s].value : textOf(statusCandidates[s]);
          if (st && st.length < 120 && st !== meName && st !== 'All Chats' && st !== 'Favs' && st.indexOf('All Chats') === -1) {
            meStatus = st === '[set a status]' ? '' : st;
            break;
          }
        }
      }

      var rows = getChatRows();
      window.__shChatRowEls = rows;
      var chats = rows.map(function(r, idx) {
        return { index: idx, name: r.name, avatar: r.avatar, subtitle: r.subtitle, unread: !!r.unread, isOnline: !!r.isOnline };
      });

      if (meName) window.__shMeName = meName;
      if (meAvatar) window.__shMeAvatar = meAvatar;
      window.__shMeStatus = meStatus;
      if (chats.length > 0) window.__shLastChats = chats;

      send({
        type: 'IM_SYNC',
        view: (chats.length > 0 || meName || allChatsBtn) ? 'inbox' : 'loading',
        meName: meName || window.__shMeName || '',
        meAvatar: meAvatar || window.__shMeAvatar || '',
        meStatus: meStatus,
        activeFilter: window.__shFilter || 'all',
        chats: chats,
        chatPartnerName: '',
        chatPartnerAvatar: '',
        messages: []
      });
    } catch (e) {}
  }

  function send(obj) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify(obj));
    }
  }

  window.__shOpenChat = function(idx, name, avatar) {
    window.__shForceChat = true;
    window.__shSelectedPartner = name || '';
    window.__shSelectedAvatar = avatar || '';
    var rows = window.__shChatRowEls || getChatRows();
    if (rows[idx] && rows[idx].el) {
      rows[idx].el.click();
      setTimeout(scrapeState, 350);
      setTimeout(scrapeState, 900);
    }
  };

  window.__shGoBackInbox = function() {
    window.__shForceChat = false;
    var btn = findBackButton();
    if (btn) {
      btn.click();
    } else if (window.history && window.history.length > 1) {
      window.history.back();
    }
    setTimeout(scrapeState, 300);
    setTimeout(scrapeState, 800);
  };

  window.__shSwitchFilter = function(filter) {
    window.__shFilter = filter;
    var target = filter === 'favs' ? 'Favs' : 'All Chats';
    var btns = document.querySelectorAll('button, a, div');
    for (var i = 0; i < btns.length; i++) {
      if (textOf(btns[i]) === target) {
        btns[i].click();
        setTimeout(scrapeState, 300);
        break;
      }
    }
  };

  window.__shSendMessage = function(msgText) {
    var inp = findChatInput();
    if (!inp) return;
    inp.focus();

    if (inp.getAttribute && inp.getAttribute('contenteditable') === 'true') {
      inp.innerText = msgText;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      var proto = inp.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value');
      if (setter && setter.set) setter.set.call(inp, msgText);
      else inp.value = msgText;
      try {
        inp.dispatchEvent(new InputEvent('input', { bubbles: true, data: msgText, inputType: 'insertText' }));
      } catch (e) {
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    }

    setTimeout(function() {
      var sendBtn = findSendButton(inp);
      var form = inp.closest('form');
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        sendBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        sendBtn.click();
      } else if (form && form.requestSubmit) {
        form.requestSubmit();
      } else if (form) {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      } else {
        inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        inp.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        inp.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      }
      setTimeout(scrapeState, 400);
      setTimeout(scrapeState, 1100);
    }, 120);
  };

  window.__shUpdateStatus = function(newStatus) {
    // Click edit status icon/box in inbox
    var statusCandidates = document.querySelectorAll('div, button, a, span');
    for (var i = 0; i < statusCandidates.length; i++) {
      var r = statusCandidates[i].getBoundingClientRect();
      var t = textOf(statusCandidates[i]);
      if (r.top > 70 && r.top < 240 && (t === '[set a status]' || t === window.__shMeStatus || (statusCandidates[i].tagName === 'BUTTON' && r.left > window.innerWidth * 0.6))) {
        statusCandidates[i].click();
        break;
      }
    }
    setTimeout(function() {
      var inp = document.querySelector('input[type="text"], input:not([type]), textarea');
      if (!inp) return;
      var proto = inp.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value');
      if (setter && setter.set) setter.set.call(inp, newStatus);
      else inp.value = newStatus;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      setTimeout(function() {
        var form = inp.closest('form');
        var saveBtn = form && form.querySelector('button[type="submit"], button');
        if (saveBtn) saveBtn.click();
        else inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
        window.__shMeStatus = newStatus;
        setTimeout(scrapeState, 450);
      }, 100);
    }, 300);
  };

  scrapeState();
  window.__shImInterval = setInterval(scrapeState, 3200);
  if (document.body) {
    window.__shImObserver = new MutationObserver(function() {
      clearTimeout(window.__shDebounce);
      window.__shDebounce = setTimeout(scrapeState, 180);
    });
    window.__shImObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
})();
true;
`;

export const MessagesScreen: React.FC<MessagesScreenProps> = ({
  sessionVersion,
  isActive,
  onRequestLogin,
  onOpenProfile,
  onIncomingMessage,
}) => {
  const { theme, triggerHaptic } = useAppSettings();
  const webRef = useRef<WebView>(null);
  const flatListRef = useRef<FlatList<ImBubble>>(null);
  const seenChatCountsRef = useRef<Record<string, number>>({});
  const inboxSnapshotRef = useRef<Record<string, { subtitle: string; unread: boolean }> | null>(null);
  const lastNotifRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const [onlineFriends, setOnlineFriends] = useState<SpaceHeyPerson[]>([]);

  const [state, setState] = useState<ImBridgeState>({
    type: 'IM_SYNC',
    view: 'loading',
    meName: '',
    meStatus: '',
    activeFilter: 'all',
    chats: [],
    chatPartnerName: '',
    messages: [],
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusDraft, setStatusDraft] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [slowLoading, setSlowLoading] = useState(false);
  const [partnerPresence, setPartnerPresence] = useState<PartnerPresence | null>(null);
  const prevSessionRef = useRef(sessionVersion);

  useEffect(() => {
    // Only force-reload WebView when sessionVersion actually increments (after login)
    if (prevSessionRef.current !== sessionVersion) {
      prevSessionRef.current = sessionVersion;
      setState((prev) => ({ ...prev, view: 'loading' }));
      webRef.current?.reload();
    }

    let mounted = true;
    const syncOnline = () => {
      fetchOnlineFriends()
        .then((list) => {
          if (mounted) setOnlineFriends(list);
        })
        .catch(() => {});
    };
    syncOnline();
    const timer = setInterval(syncOnline, 300000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [sessionVersion]);

  // Safety net: if IM bridge is still loading after 3.5s, re-inject script; after 7s show manual retry
  useEffect(() => {
    if (state.view !== 'loading') {
      setSlowLoading(false);
      return;
    }
    const t1 = setTimeout(() => {
      webRef.current?.injectJavaScript(HEADLESS_IM_BRIDGE_SCRIPT);
    }, 3500);
    const t2 = setTimeout(() => {
      setSlowLoading(true);
    }, 7000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [state.view]);

  // Fetch real online / "Last Active" status whenever entering a chat room
  useEffect(() => {
    if (state.view !== 'chat' || !state.chatPartnerName) {
      setPartnerPresence(null);
      return;
    }
    let active = true;
    fetchPartnerPresence(state.chatPartnerName)
      .then((res) => {
        if (active) setPartnerPresence(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.view, state.chatPartnerName]);

  const handleManualRefresh = useCallback(() => {
    triggerHaptic('light');
    setRefreshing(true);
    setSlowLoading(false);
    webRef.current?.reload();
    fetchOnlineFriends()
      .then((list) => setOnlineFriends(list))
      .catch(() => {})
      .finally(() => setTimeout(() => setRefreshing(false), 900));
  }, [triggerHaptic]);

  const emitIncomingOnce = useCallback(
    (sender: string, preview: string) => {
      const cleanSender = sender.trim() || 'SpaceHey';
      const cleanPreview = preview.trim() || 'Yeni bir mesajın var';
      const key = `${cleanSender}::${cleanPreview}`;
      const now = Date.now();
      if (lastNotifRef.current.key === key && now - lastNotifRef.current.at < 8000) {
        return;
      }
      lastNotifRef.current = { key, at: now };
      onIncomingMessage?.(cleanSender, cleanPreview);
    },
    [onIncomingMessage]
  );

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const raw = JSON.parse(event.nativeEvent.data) as
          | ImBridgeState
          | { type: 'IM_WEB_NOTIF'; title?: string; body?: string };

        if (raw?.type === 'IM_WEB_NOTIF') {
          emitIncomingOnce(raw.title || 'SpaceHey', raw.body || 'Yeni mesaj');
          return;
        }

        const parsed = raw as ImBridgeState;
        if (parsed?.type === 'IM_SYNC') {
          // 1. Detect new incoming message while viewing a specific chat
          if (parsed.view === 'chat' && parsed.messages.length > 0 && parsed.chatPartnerName) {
            const partner = parsed.chatPartnerName;
            const incomingMsgs = parsed.messages.filter((m) => !m.isMine);
            const prevCount = seenChatCountsRef.current[partner];
            if (prevCount !== undefined && incomingMsgs.length > prevCount) {
              const latest = incomingMsgs[incomingMsgs.length - 1];
              if (latest) {
                emitIncomingOnce(partner, latest.text);
              }
            }
            seenChatCountsRef.current[partner] = incomingMsgs.length;
          }

          // 2. Detect new incoming message while in inbox (or on another tab like Blogs/Explore)
          if (parsed.view === 'inbox' && parsed.chats.length > 0) {
            const prevSnap = inboxSnapshotRef.current;
            const nextSnap: Record<string, { subtitle: string; unread: boolean }> = {};
            for (const c of parsed.chats) {
              const sub = (c.subtitle || '').trim();
              const unread = !!c.unread;
              nextSnap[c.name] = { subtitle: sub, unread };

              if (prevSnap) {
                const old = prevSnap[c.name];
                const isNewChatAtTop = !old && c.index === 0;
                const subtitleChanged = !!old && !!sub && sub !== old.subtitle;
                const becameUnread = !!old && unread && !old.unread;
                if (isNewChatAtTop || subtitleChanged || becameUnread) {
                  emitIncomingOnce(c.name, sub || 'Sana yeni bir mesaj gönderdi');
                }
              }
            }
            inboxSnapshotRef.current = nextSnap;
          }

          setState((prev) => ({
            ...parsed,
            // Preserve valid avatar & chats if a transient frame returns empty on 'all'
            meName: parsed.meName || prev.meName,
            meAvatar: parsed.meAvatar || prev.meAvatar,
            chats:
              parsed.chats.length > 0 || parsed.activeFilter === 'favs'
                ? parsed.chats
                : prev.chats,
          }));
        }
      } catch {
        // Ignore non-JSON
      }
    },
    [emitIncomingOnce]
  );

  const handleNavChange = useCallback((nav: WebViewNavigation) => {
    if ((nav.url || '').toLowerCase().includes('spacehey.com/login')) {
      setState((prev) => ({ ...prev, view: 'login' }));
    }
  }, []);

  const openChat = (chat: ImChatSummary) => {
    triggerHaptic('light');
    // Immediately switch UI into Chat Room while messages stream in
    setState((prev) => ({
      ...prev,
      view: 'chat',
      chatPartnerName: chat.name,
      chatPartnerAvatar: chat.avatar,
      messages: [],
    }));
    webRef.current?.injectJavaScript(
      `window.__shOpenChat && window.__shOpenChat(${chat.index}, ${JSON.stringify(chat.name)}, ${JSON.stringify(chat.avatar || '')}); true;`
    );
  };

  const goBackToInbox = () => {
    triggerHaptic('light');
    webRef.current?.injectJavaScript('window.__shGoBackInbox && window.__shGoBackInbox(); true;');
  };

  const switchFilter = (filter: 'all' | 'favs') => {
    triggerHaptic('selection');
    setState((prev) => ({ ...prev, activeFilter: filter }));
    webRef.current?.injectJavaScript(
      `window.__shSwitchFilter && window.__shSwitchFilter(${JSON.stringify(filter)}); true;`
    );
  };

  const sendMessage = () => {
    const text = draft.trim();
    if (!text) return;
    triggerHaptic('medium');
    // Optimistically show bubble immediately
    setState((prev) => ({
      ...prev,
      messages: [
        ...prev.messages,
        { id: `opt-${Date.now()}`, text, isMine: true, time: 'Gönderiliyor...' },
      ],
    }));
    setDraft('');
    webRef.current?.injectJavaScript(
      `window.__shSendMessage && window.__shSendMessage(${JSON.stringify(text)}); true;`
    );
  };

  const saveStatus = () => {
    const next = statusDraft.trim();
    triggerHaptic('medium');
    setState((prev) => ({ ...prev, meStatus: next }));
    setStatusModalOpen(false);
    webRef.current?.injectJavaScript(
      `window.__shUpdateStatus && window.__shUpdateStatus(${JSON.stringify(next)}); true;`
    );
  };

  const filteredChats = useMemo(
    () =>
      state.chats.filter((c) =>
        !searchQuery.trim()
          ? true
          : c.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
      ),
    [state.chats, searchQuery]
  );

  const noteStripItems = useMemo(() => {
    const items: {
      key: string;
      name: string;
      avatar?: string;
      note?: string;
      isOnline: boolean;
      chat?: ImChatSummary;
      userId?: string;
    }[] = [];
    const seen = new Set<string>();

    for (const f of onlineFriends) {
      const norm = f.name.trim().toLowerCase();
      seen.add(norm);
      const matchingChat = state.chats.find((c) => c.name.trim().toLowerCase() === norm);
      items.push({
        key: `online-${f.id}`,
        name: f.name,
        avatar: f.avatar || matchingChat?.avatar,
        note: matchingChat?.subtitle,
        isOnline: true,
        chat: matchingChat,
        userId: f.id,
      });
    }

    for (const c of state.chats) {
      const norm = c.name.trim().toLowerCase();
      if (seen.has(norm)) continue;
      if (!c.subtitle && !c.isOnline) continue;
      seen.add(norm);
      items.push({
        key: `note-${c.index}-${c.name}`,
        name: c.name,
        avatar: c.avatar,
        note: c.subtitle,
        isOnline: !!c.isOnline,
        chat: c,
      });
    }

    return items;
  }, [onlineFriends, state.chats]);

  // Hidden headless IM engine WebView
  const hiddenBridge =
    Platform.OS !== 'web' ? (
      <View style={styles.hiddenBridge} pointerEvents="none">
        <TypedWebView
          ref={webRef}
          source={{ uri: SPACEHEY_URLS.im }}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          domStorageEnabled
          javaScriptEnabled
          injectedJavaScript={HEADLESS_IM_BRIDGE_SCRIPT}
          onLoadEnd={() => webRef.current?.injectJavaScript(HEADLESS_IM_BRIDGE_SCRIPT)}
          onMessage={handleMessage}
          onNavigationStateChange={handleNavChange}
          style={styles.hiddenBridgeWeb}
        />
      </View>
    ) : null;

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Ionicons name="chatbubble-ellipses" size={44} color={theme.primary} />
        <Text style={[styles.cardTitle, { color: theme.text }]}>SpaceHey Mesajlar</Text>
        <Text style={[styles.cardSub, { color: theme.textMuted }]}>
          Instagram DM tarzı canlı sohbet Android / iOS uygulamasında çalışır.
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.background },
        !isActive && styles.hiddenContainer,
      ]}
      pointerEvents={isActive ? 'auto' : 'none'}
    >
      {hiddenBridge}

      {state.view === 'login' ? (
        <View style={styles.center}>
          <View
            style={[
              styles.loginCard,
              { backgroundColor: theme.surface, borderColor: theme.borderStrong },
            ]}
          >
            <View style={[styles.iconCircle, { backgroundColor: theme.primarySoft }]}>
              <Ionicons name="chatbubble-ellipses" size={34} color={theme.primary} />
            </View>
            <Text style={[styles.cardTitle, { color: theme.text }]}>SpaceHey Mesajlar</Text>
            <Text style={[styles.cardSub, { color: theme.textMuted }]}>
              Eski mesajlarını görmek, durum (not) paylaşmak ve arkadaşlarınla yazışmak için giriş
              yap.
            </Text>
            <TouchableOpacity
              style={[styles.loginBtn, { backgroundColor: theme.primary }]}
              onPress={() => {
                triggerHaptic('medium');
                onRequestLogin();
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
              <Text style={styles.loginBtnText}>SpaceHey ile Giriş Yap</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : state.view === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={[styles.cardSub, { color: theme.textMuted }]}>
            Sohbetlerin getiriliyor...
          </Text>
          {slowLoading && (
            <TouchableOpacity
              style={[styles.retryBtn, { backgroundColor: theme.primary }]}
              onPress={handleManualRefresh}
              activeOpacity={0.85}
            >
              <Ionicons name="refresh" size={16} color="#FFFFFF" />
              <Text style={styles.retryBtnText}>Yeniden Bağlan</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : state.view === 'chat' ? (
        /* ==================== 100% NATIVE INSTAGRAM-DM CHAT ROOM ==================== */
        <KeyboardAvoidingView
          style={styles.container}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
        >
          {/* Chat Header */}
          <View
            style={[
              styles.chatHeader,
              { backgroundColor: theme.surface, borderBottomColor: theme.border },
            ]}
          >
            <TouchableOpacity onPress={goBackToInbox} hitSlop={10} style={styles.chatBackBtn}>
              <Ionicons name="arrow-back" size={22} color={theme.text} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.chatHeaderProfileTap}
              activeOpacity={0.75}
              onPress={() => {
                if (partnerPresence?.userId) {
                  triggerHaptic('light');
                  onOpenProfile(partnerPresence.userId);
                }
              }}
            >
              {state.chatPartnerAvatar ? (
                <Image source={{ uri: state.chatPartnerAvatar }} style={styles.chatHeaderAvatar} />
              ) : (
                <View style={[styles.chatHeaderAvatarFallback, { backgroundColor: theme.primary }]}>
                  <Text style={styles.avatarLetter}>
                    {(state.chatPartnerName || 'S').charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}

              <View style={styles.chatHeaderMeta}>
                <Text style={[styles.chatHeaderName, { color: theme.text }]} numberOfLines={1}>
                  {state.chatPartnerName}
                </Text>
                <View style={styles.chatHeaderSubRow}>
                  {partnerPresence?.isOnline && (
                    <View style={[styles.activeDot, { backgroundColor: theme.onlineGreen }]} />
                  )}
                  <Text
                    style={[
                      styles.chatHeaderSub,
                      {
                        color: partnerPresence?.isOnline
                          ? theme.onlineGreen
                          : theme.textMuted,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {partnerPresence ? partnerPresence.label : 'Durum kontrol ediliyor...'}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          </View>

          {/* Messages List */}
          <FlatList
            ref={flatListRef}
            data={state.messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messagesList}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
            renderItem={({ item }) => (
              <View style={[styles.bubbleWrap, item.isMine ? styles.bubbleRight : styles.bubbleLeft]}>
                <View
                  style={[
                    styles.bubble,
                    item.isMine
                      ? { backgroundColor: '#2563EB', borderBottomRightRadius: 6 }
                      : {
                          backgroundColor: theme.surfaceElevated,
                          borderColor: theme.border,
                          borderWidth: 1,
                          borderBottomLeftRadius: 6,
                        },
                  ]}
                >
                  <Text
                    style={[
                      styles.bubbleText,
                      { color: item.isMine ? '#FFFFFF' : theme.text },
                    ]}
                  >
                    {item.text}
                  </Text>
                </View>
                {item.time ? (
                  <Text style={[styles.bubbleTime, { color: theme.textMuted }]}>{item.time}</Text>
                ) : null}
              </View>
            )}
            ListEmptyComponent={
              <View style={styles.emptyChat}>
                <Ionicons name="chatbubbles-outline" size={38} color={theme.textMuted} />
                <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                  Mesajlar yükleniyor...
                </Text>
              </View>
            }
          />

          {/* Instagram-DM Pill Composer */}
          <View
            style={[
              styles.composerBar,
              { backgroundColor: theme.surface, borderTopColor: theme.border },
            ]}
          >
            <View
              style={[
                styles.composerInputWrap,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Mesaj yaz..."
                placeholderTextColor={theme.textMuted}
                style={[styles.composerInput, { color: theme.text }]}
                multiline
                maxLength={1000}
              />
              <TouchableOpacity
                onPress={sendMessage}
                disabled={!draft.trim()}
                style={[
                  styles.sendBtn,
                  { backgroundColor: draft.trim() ? '#2563EB' : theme.border },
                ]}
                activeOpacity={0.85}
              >
                <Ionicons name="send" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      ) : (
        /* ==================== 100% NATIVE INSTAGRAM-DM INBOX + NOTES ==================== */
        <FlatList
          data={filteredChats}
          keyExtractor={(item) => `${item.index}-${item.name}`}
          contentContainerStyle={styles.inboxContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleManualRefresh}
              tintColor={theme.primary}
              colors={[theme.primary]}
            />
          }
          ListHeaderComponent={
            <View style={styles.inboxHeader}>
              {/* Instagram Notes (Status) Horizontal Strip */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.notesRow}
              >
                {/* My Note / Status Card */}
                <TouchableOpacity
                  style={styles.noteItem}
                  activeOpacity={0.82}
                  onPress={() => {
                    triggerHaptic('light');
                    setStatusDraft(state.meStatus || '');
                    setStatusModalOpen(true);
                  }}
                >
                  <View
                    style={[
                      styles.noteBubble,
                      {
                        backgroundColor: theme.surfaceElevated,
                        borderColor: theme.borderStrong,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.noteBubbleText,
                        { color: state.meStatus ? theme.text : theme.textMuted },
                      ]}
                      numberOfLines={2}
                    >
                      {state.meStatus || 'Not bırak...'}
                    </Text>
                  </View>
                  <View style={styles.noteAvatarWrap}>
                    {state.meAvatar ? (
                      <Image source={{ uri: state.meAvatar }} style={styles.noteAvatar} />
                    ) : (
                      <View
                        style={[styles.noteAvatarFallback, { backgroundColor: theme.primary }]}
                      >
                        <Text style={styles.noteAvatarLetter}>
                          {(state.meName || 'S').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View
                      style={[
                        styles.notePlusBadge,
                        { backgroundColor: theme.primary, borderColor: theme.background },
                      ]}
                    >
                      <Ionicons name="add" size={12} color="#FFFFFF" />
                    </View>
                  </View>
                  <Text style={[styles.noteLabel, { color: theme.textMuted }]} numberOfLines={1}>
                    Notun
                  </Text>
                </TouchableOpacity>

                {/* Friends' Notes & Real Online Friends Strip */}
                {noteStripItems.map((item) => (
                  <TouchableOpacity
                    key={item.key}
                    style={styles.noteItem}
                    activeOpacity={0.82}
                    onPress={() => {
                      if (item.chat) openChat(item.chat);
                      else if (item.userId) {
                        triggerHaptic('light');
                        onOpenProfile(item.userId);
                      }
                    }}
                  >
                    {item.note ? (
                      <View
                        style={[
                          styles.noteBubble,
                          {
                            backgroundColor: theme.primarySoft,
                            borderColor: theme.primary,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.noteBubbleText, { color: theme.text }]}
                          numberOfLines={2}
                        >
                          {item.note}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.noteBubbleSpacer} />
                    )}
                    <View style={styles.noteAvatarWrap}>
                      {item.avatar ? (
                        <Image source={{ uri: item.avatar }} style={styles.noteAvatar} />
                      ) : (
                        <View
                          style={[
                            styles.noteAvatarFallback,
                            { backgroundColor: theme.accentOrange },
                          ]}
                        >
                          <Text style={styles.noteAvatarLetter}>
                            {item.name.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      {item.isOnline && (
                        <View
                          style={[
                            styles.noteOnlineDot,
                            { backgroundColor: theme.onlineGreen, borderColor: theme.background },
                          ]}
                        />
                      )}
                    </View>
                    <Text style={[styles.noteLabel, { color: theme.text }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Search Bar */}
              <View
                style={[
                  styles.searchWrap,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Ionicons name="search" size={16} color={theme.textMuted} />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Sohbetlerde ara..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.searchInput, { color: theme.text }]}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <Ionicons name="close-circle" size={17} color={theme.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Filter Tabs: Tümü | Favoriler */}
              <View style={styles.filterRow}>
                <TouchableOpacity
                  style={[
                    styles.filterTab,
                    {
                      backgroundColor:
                        state.activeFilter === 'all' ? theme.primary : theme.surface,
                      borderColor:
                        state.activeFilter === 'all' ? theme.primary : theme.border,
                    },
                  ]}
                  onPress={() => switchFilter('all')}
                >
                  <Text
                    style={[
                      styles.filterTabText,
                      { color: state.activeFilter === 'all' ? '#FFFFFF' : theme.textSecondary },
                    ]}
                  >
                    Tüm Sohbetler
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterTab,
                    {
                      backgroundColor:
                        state.activeFilter === 'favs' ? theme.primary : theme.surface,
                      borderColor:
                        state.activeFilter === 'favs' ? theme.primary : theme.border,
                    },
                  ]}
                  onPress={() => switchFilter('favs')}
                >
                  <Ionicons
                    name="star"
                    size={13}
                    color={state.activeFilter === 'favs' ? '#FFFFFF' : theme.accentOrange}
                  />
                  <Text
                    style={[
                      styles.filterTabText,
                      { color: state.activeFilter === 'favs' ? '#FFFFFF' : theme.textSecondary },
                    ]}
                  >
                    Favoriler
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.chatRow,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
              activeOpacity={0.8}
              onPress={() => openChat(item)}
            >
              {item.avatar ? (
                <Image source={{ uri: item.avatar }} style={styles.chatRowAvatar} />
              ) : (
                <View style={[styles.chatRowAvatarFallback, { backgroundColor: theme.primary }]}>
                  <Text style={styles.avatarLetter}>{item.name.charAt(0).toUpperCase()}</Text>
                </View>
              )}
              <View style={styles.chatRowBody}>
                <Text style={[styles.chatRowName, { color: theme.text }]} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={[styles.chatRowSub, { color: theme.textMuted }]} numberOfLines={1}>
                  {item.subtitle || 'Sohbeti açmak için dokun'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.emptyInbox}>
              <Ionicons name="chatbubble-outline" size={40} color={theme.textMuted} />
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                Sohbet bulunamadı.
              </Text>
            </View>
          }
        />
      )}

      {/* Cute Native Status / Note Editor Modal */}
      <Modal
        visible={statusModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setStatusModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={[styles.modalOverlay, { backgroundColor: theme.overlay }]}
          behavior="padding"
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              setStatusModalOpen(false);
            }}
          />
          <View
            style={[
              styles.statusCard,
              { backgroundColor: theme.surface, borderColor: theme.borderStrong },
            ]}
          >
            <View style={styles.statusHeader}>
              <View style={styles.statusTitleRow}>
                <Ionicons name="sparkles" size={18} color={theme.accentOrange} />
                <Text style={[styles.statusTitle, { color: theme.text }]}>Not / Durum Paylaş</Text>
              </View>
              <TouchableOpacity onPress={() => setStatusModalOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <TextInput
              value={statusDraft}
              onChangeText={setStatusDraft}
              placeholder="Aklından ne geçiyor? (Örn: Müzik dinliyorum 🎧)"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.statusInput,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
              maxLength={80}
              autoFocus
            />

            <View style={styles.statusActions}>
              <TouchableOpacity
                style={[styles.statusCancelBtn, { borderColor: theme.border }]}
                onPress={() => setStatusModalOpen(false)}
              >
                <Text style={[styles.statusCancelText, { color: theme.textSecondary }]}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.statusSaveBtn, { backgroundColor: theme.primary }]}
                onPress={saveStatus}
              >
                <Text style={styles.statusSaveText}>Paylaş</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  hiddenContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
    zIndex: -10,
  },
  hiddenBridge: {
    position: 'absolute',
    width: 390,
    height: 760,
    opacity: 0.01,
    left: -9999,
    top: -9999,
  },
  hiddenBridgeWeb: {
    width: 390,
    height: 760,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
  },
  loginCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '900',
  },
  cardSub: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  loginBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 12,
    width: '100%',
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  retryBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  // Inbox + Instagram Notes
  inboxContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 10,
  },
  inboxHeader: {
    gap: 12,
    marginBottom: 4,
  },
  notesRow: {
    gap: 14,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  noteItem: {
    width: 82,
    alignItems: 'center',
    gap: 5,
  },
  noteBubble: {
    minHeight: 34,
    maxWidth: 82,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noteBubbleSpacer: {
    height: 34,
  },
  noteBubbleText: {
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 13,
  },
  noteAvatarWrap: {
    position: 'relative',
  },
  noteAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
  },
  noteAvatarFallback: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteAvatarLetter: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
  },
  notePlusBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteOnlineDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
  },
  noteLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterTabText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  chatRowAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  chatRowAvatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
  },
  chatRowBody: {
    flex: 1,
    gap: 3,
  },
  chatRowName: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  chatRowSub: {
    fontSize: 13,
  },
  emptyInbox: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 8,
  },
  // Chat Room
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  chatBackBtn: {
    padding: 4,
  },
  chatHeaderProfileTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  chatHeaderAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  chatHeaderAvatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatHeaderMeta: {
    flex: 1,
    gap: 1,
  },
  chatHeaderName: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  chatHeaderSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  chatHeaderSub: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  messagesList: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 8,
  },
  bubbleWrap: {
    maxWidth: '80%',
    gap: 3,
  },
  bubbleRight: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  bubbleLeft: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
  },
  bubbleText: {
    fontSize: 14.5,
    lineHeight: 20,
  },
  bubbleTime: {
    fontSize: 10.5,
    paddingHorizontal: 4,
  },
  emptyChat: {
    paddingVertical: 64,
    alignItems: 'center',
    gap: 10,
  },
  composerBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  composerInputWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderWidth: 1,
    borderRadius: 24,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  composerInput: {
    flex: 1,
    fontSize: 15,
    maxHeight: 100,
    paddingVertical: 4,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Status Modal
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  statusCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 18,
    gap: 14,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusTitle: {
    fontSize: 16.5,
    fontWeight: '800',
  },
  statusInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  statusActions: {
    flexDirection: 'row',
    gap: 10,
  },
  statusCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  statusCancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusSaveBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  statusSaveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
