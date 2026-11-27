// Shown when the browser cannot create a WebGL context. Without this, Three.js
// throws during Canvas mount and the page renders blank after the first paint.
export default function WebGLFallback({ message }) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#0b1020] p-6">
      <div className="max-w-2xl border border-cyan-300/30 bg-slate-950/95 p-6 text-slate-200">
        <h1 className="text-2xl font-black tracking-widest text-cyan-200">WEBGL UNAVAILABLE</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Your browser could not create the 3D graphics context this game needs.
          This is usually a graphics-driver or browser-settings issue, not a game bug.
        </p>
        {message && (
          <p className="mt-3 break-words border border-white/10 bg-black/40 p-2 text-[11px] text-slate-400">
            {message}
          </p>
        )}
        <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm text-slate-300">
          <li>Close other tabs and browser windows, then restart the browser.</li>
          <li>Enable hardware acceleration in your browser settings, then restart.</li>
          <li>Update your graphics drivers, or try a different browser (Chrome, Edge or Firefox).</li>
          <li>
            If you are on a software renderer, launch with
            <code className="mx-1 text-cyan-300">--enable-unsafe-swiftshader --use-angle=swiftshader</code>
            to force software WebGL.
          </li>
        </ul>
        <button
          onClick={() => window.location.reload()}
          className="mt-5 border border-cyan-300/40 bg-cyan-300/10 px-4 py-2 text-sm font-bold text-cyan-100 hover:bg-cyan-300/20"
        >
          RETRY
        </button>
      </div>
    </div>
  )
}
