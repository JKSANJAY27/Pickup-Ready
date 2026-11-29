// Browser audio for Gemini Live. Each call owns its resources, including cancelled starts.
(() => {
  let current = null;
  const WORKLET = `class P extends AudioWorkletProcessor{process(i){const c=i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('pcm',P)`;

  function stopPlayback(session) {
    for (const source of session.sources) {
      try { source.stop(); } catch { /* Already finished. */ }
    }
    session.sources = [];
    session.nextTime = 0;
  }

  function cleanup(session) {
    if (!session) return Promise.resolve();
    if (session.cleanup) return session.cleanup;
    session.active = false;
    session.events?.close();
    session.node?.disconnect();
    session.stream?.getTracks().forEach((track) => track.stop());
    stopPlayback(session);
    session.cleanup = (async () => {
      await Promise.allSettled([session.captureContext?.close(), session.playContext?.close()]);
      if (session.id) await fetch(`/api/live/stop?session=${session.id}`, { method: 'POST', keepalive: true }).catch(() => {});
    })();
    return session.cleanup;
  }

  function toPcm16(session, samples) {
    const ratio = session.captureContext.sampleRate / 16000;
    const output = [];
    for (const sample of samples) {
      session.phase++;
      session.sum += sample;
      session.count++;
      if (session.phase >= ratio) {
        output.push(Math.max(-1, Math.min(1, session.sum / session.count)) * 32767);
        session.phase -= ratio;
        session.sum = 0;
        session.count = 0;
      }
    }
    return Int16Array.from(output);
  }

  function play(session, encoded) {
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const pcm = new Int16Array(bytes.buffer);
    const buffer = session.playContext.createBuffer(1, pcm.length, 24000);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < pcm.length; index++) channel[index] = pcm[index] / 32768;
    const source = session.playContext.createBufferSource();
    source.buffer = buffer;
    source.connect(session.playbackGain);
    session.nextTime = Math.max(session.nextTime, session.playContext.currentTime);
    source.start(session.nextTime);
    session.nextTime += buffer.duration;
    session.sources.push(source);
    source.onended = () => { session.sources = session.sources.filter((item) => item !== source); };
  }

  window.startLive = async (retailerId, hooks, options = {}) => {
    if (current) { const previous = current; current = null; await cleanup(previous); }
    const session = { id: null, active: true, sources: [], nextTime: 0, phase: 0, sum: 0, count: 0, queue: [], length: 0, uploads: Promise.resolve() };
    current = session;
    try {
      const response = await fetch(options.owner ? '/api/owner/live/start' : '/api/live/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ retailer_id: retailerId, read_report: options.readReport === true, read_analysis: options.readAnalysis === true }) });
      if (!response.ok) throw new Error((await response.json()).message || 'Could not start the call');
      const { session: id } = await response.json();
      if (current !== session) {
        await fetch(`/api/live/stop?session=${id}`, { method: 'POST', keepalive: true }).catch(() => {});
        return;
      }
      session.id = id;
      session.playContext = new AudioContext({ sampleRate: 24000 });
      session.playbackGain = session.playContext.createGain();
      session.playbackGain.connect(session.playContext.destination);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (current !== session) { stream.getTracks().forEach((track) => track.stop()); return; }
      session.stream = stream;
      session.captureContext = new AudioContext();
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      try { await session.captureContext.audioWorklet.addModule(url); }
      finally { URL.revokeObjectURL(url); }
      if (current !== session) return;
      session.node = new AudioWorkletNode(session.captureContext, 'pcm');
      session.captureContext.createMediaStreamSource(stream).connect(session.node);
      const mute = session.captureContext.createGain();
      mute.gain.value = 0;
      session.node.connect(mute);
      mute.connect(session.captureContext.destination);
      session.node.port.onmessage = (event) => {
        if (!session.active || current !== session) return;
        const pcm = toPcm16(session, event.data);
        session.queue.push(pcm);
        session.length += pcm.length;
        if (session.length < 1600) return;
        const combined = new Int16Array(session.length);
        let offset = 0;
        for (const chunk of session.queue) { combined.set(chunk, offset); offset += chunk.length; }
        session.queue = [combined.subarray(1600)];
        session.length -= 1600;
        session.uploads = session.uploads.then(async () => {
          if (!session.active || current !== session) return;
          const uploaded = await fetch(`/api/live/audio?session=${session.id}`, { method: 'POST', body: combined.slice(0, 1600).buffer });
          if (!uploaded.ok) throw new Error('Audio upload failed');
        }).catch(async (error) => {
          if (current !== session) return;
          current = null;
          await cleanup(session);
          hooks({ type: 'error', message: error.message });
        });
      };
      session.events = new EventSource(`/api/live/events?session=${session.id}`);
      session.events.onmessage = (message) => {
        if (current !== session || !session.active) return;
        const event = JSON.parse(message.data);
        if (event.type === 'audio') play(session, event.data);
        if (event.type === 'interrupted') stopPlayback(session);
        hooks(event);
      };
      session.events.onerror = () => {
        if (current === session && session.active) hooks({ type: 'error', message: 'Live connection interrupted. Call the shop again.' });
      };
    } catch (error) {
      if (current === session) current = null;
      await cleanup(session);
      throw error;
    }
  };
  window.setLiveMuted = (muted) => current?.stream?.getAudioTracks().forEach((track) => { track.enabled = !muted; });
  window.setLiveSpeaker = (enabled) => { if (current?.playbackGain) current.playbackGain.gain.value = enabled ? 1 : 0; };
  window.liveDrainMs = () => current ? Math.max(0, (current.nextTime - (current.playContext?.currentTime || 0)) * 1000) : 0;
  window.stopLive = () => { const session = current; current = null; return cleanup(session); };
})();
