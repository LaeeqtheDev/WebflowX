"use client"
// A short chime for a notification that lands while the person is looking at something else.
//
// Made with the Web Audio API rather than an audio file: nothing to download, nothing to cache, and
// it still works with no connection. Two soft notes, quiet enough not to make anyone jump.
let context: AudioContext | null = null

export const playNotificationSound = () => {
    try {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Ctor) return
        context ??= new Ctor()
        // Browsers hold the audio context shut until the person has interacted with the page. By the
        // time they are signed in and working they have, but a refused resume is not worth reporting.
        if (context.state === "suspended") void context.resume().catch(() => {})
        if (context.state !== "running") return

        const now = context.currentTime
        for (const [at, hz] of [[0, 784], [0.12, 1047]] as const) {
            const osc = context.createOscillator()
            const gain = context.createGain()
            osc.type = "sine"
            osc.frequency.value = hz
            gain.gain.setValueAtTime(0.0001, now + at)
            gain.gain.exponentialRampToValueAtTime(0.06, now + at + 0.015)
            gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.18)
            osc.connect(gain).connect(context.destination)
            osc.start(now + at)
            osc.stop(now + at + 0.2)
        }
    } catch {
        // no audio on this device, or the browser refused: silence is an acceptable outcome
    }
}
