/* nexus_p2p_sync.js — نقل مشفّر مباشر بين جهازين عبر WebRTC دون خادم وسيط */
(function(){
  'use strict';
  let pc = null, dc = null;
  let onMsg = () => {}, onState = () => {};

  function waitIceComplete(conn) {
    return new Promise(resolve => {
      if (conn.iceGatheringState === 'complete') return resolve();
      const fn = () => {
        if (conn.iceGatheringState === 'complete') {
          conn.removeEventListener('icegatheringstatechange', fn);
          resolve();
        }
      };
      conn.addEventListener('icegatheringstatechange', fn);
      setTimeout(resolve, 2500);
    });
  }

  function makePC() {
    if (pc) { try { pc.close(); } catch {} }
    pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    pc.onconnectionstatechange = () => onState(pc.connectionState);
    pc.ondatachannel = (ev) => { dc = ev.channel; bindDC(); };
    return pc;
  }

  function bindDC() {
    if (!dc) return;
    dc.onopen = () => onState('connected');
    dc.onclose = () => onState('closed');
    dc.onmessage = (ev) => onMsg(ev.data);
  }

  async function createOffer() {
    const conn = makePC();
    dc = conn.createDataChannel('nexus_sync');
    bindDC();
    const offer = await conn.createOffer();
    await conn.setLocalDescription(offer);
    await waitIceComplete(conn);
    return btoa(unescape(encodeURIComponent(JSON.stringify(conn.localDescription))));
  }

  async function acceptOfferAndAnswer(b64Offer) {
    const conn = makePC();
    const offer = JSON.parse(decodeURIComponent(escape(atob(b64Offer.trim()))));
    await conn.setRemoteDescription(offer);
    const ans = await conn.createAnswer();
    await conn.setLocalDescription(ans);
    await waitIceComplete(conn);
    return btoa(unescape(encodeURIComponent(JSON.stringify(conn.localDescription))));
  }

  async function acceptAnswer(b64Ans) {
    if (!pc) throw new Error('أنشئ Offer أولاً');
    const ans = JSON.parse(decodeURIComponent(escape(atob(b64Ans.trim()))));
    await pc.setRemoteDescription(ans);
  }

  function sendJson(obj) {
    if (!dc || dc.readyState !== 'open') throw new Error('القناة غير متصلة بعد');
    dc.send(JSON.stringify(obj));
  }

  window.NexusP2P = {
    createOffer, acceptOfferAndAnswer, acceptAnswer, sendJson,
    onMessage: fn => { onMsg = fn; },
    onState: fn => { onState = fn; }
  };
})();
