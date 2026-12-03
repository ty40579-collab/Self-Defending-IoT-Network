/**
 * components/NetworkCanvas.tsx
 * ------------------------------------------------------------
 * React host for three/NetworkScene. Owns lifecycle, hover
 * readout, legend and the non-3D fallback that appears when a
 * WebGL context cannot be created.
 */

import { useEffect, useRef, useState } from "react";
import { NetworkScene, type HoverInfo, type SceneNode } from "@/three/NetworkScene";
import { STATE_COLOR, STATE_LABEL } from "@/core/format";
import { useApp } from "@/core/store";

interface Props {
  nodes: SceneNode[];
  selected?: string | null;
  onSelect?: (uid: string | null) => void;
  height?: number | string;
  className?: string;
  compact?: boolean;
}

export function NetworkCanvas({
  nodes,
  selected = null,
  onSelect,
  height = 520,
  className = "",
  compact = false,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<NetworkScene | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const { reducedMotion } = useApp();
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  const nodeKey = nodes.map((n) => `${n.uid}:${n.state}`).join("|");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let scene: NetworkScene | null = null;
    try {
      scene = new NetworkScene(
        host,
        {
          onSelect: (uid) => selectRef.current?.(uid),
          onHover: setHover,
        },
        reducedMotion,
      );
      sceneRef.current = scene;
    } catch (err) {
      setFallback(
        (err as Error)?.message ||
          "WebGL could not be initialised on this device.",
      );
      sceneRef.current = null;
      return;
    }
    return () => {
      scene?.dispose();
      sceneRef.current = null;
    };
    // Scene is created once; node updates flow through setNodes below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  useEffect(() => {
    if (!sceneRef.current) return;
    const parsed = nodeKey
      .split("|")
      .filter(Boolean)
      .map((entry) => {
        const [uid, state] = entry.split(":");
        const n = nodes.find((x) => x.uid === uid);
        return {
          uid,
          state: state as SceneNode["state"],
          label: n?.label ?? uid,
          kind: n?.kind,
        };
      });
    sceneRef.current.setNodes(parsed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeKey]);

  useEffect(() => {
    sceneRef.current?.setSelected(selected);
  }, [selected]);

  const hoveredNode = hover ? nodes.find((n) => n.uid === hover.uid) : null;

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ height }}>
      {fallback ? (
        <div className="flex h-full flex-col gap-3 p-4">
          <p className="text-[12.5px] leading-relaxed text-amber">
            3D plot unavailable — {fallback} Showing the flat topology fallback.
          </p>
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {nodes.map((n) => (
              <li
                key={n.uid}
                className="flex items-center justify-between gap-3 border border-line bg-abyss px-3 py-2"
              >
                <span className="truncate text-[12.5px] text-ink">{n.label}</span>
                <span
                  className="chip shrink-0"
                  style={{ color: STATE_COLOR[n.state], borderColor: `${STATE_COLOR[n.state]}55` }}
                >
                  {STATE_LABEL[n.state]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div ref={hostRef} className="relative z-[1] h-full w-full" />

          {/* hover reticle readout */}
          {hover && hoveredNode && (
            <div
              className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[135%]"
              style={{
                left: hover.x - (hostRef.current?.getBoundingClientRect().left ?? 0),
                top: hover.y - (hostRef.current?.getBoundingClientRect().top ?? 0),
              }}
            >
              <div className="border border-cyan/60 bg-void/92 px-2.5 py-1.5 shadow-[0_0_24px_rgba(56,225,232,0.25)]">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-cyan">
                  {hoveredNode.uid}
                </div>
                <div className="mt-0.5 max-w-[220px] truncate text-[12px] text-ink">
                  {hoveredNode.label}
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <span
                    className="dot"
                    style={{ background: STATE_COLOR[hoveredNode.state] }}
                  />
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-dim">
                    {STATE_LABEL[hoveredNode.state]}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* corner brackets */}
          <span className="hud-corner left-3 top-3 border-r-0 border-b-0" />
          <span className="hud-corner right-3 top-3 border-l-0 border-b-0" />
          <span className="hud-corner bottom-3 left-3 border-r-0 border-t-0" />
          <span className="hud-corner bottom-3 right-3 border-l-0 border-t-0" />

          {!compact && (
            <div className="pointer-events-none absolute bottom-4 left-4 z-10 space-y-1.5">
              <p className="label">plot legend</p>
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {(["online", "isolated", "recovering", "inactive", "unknown"] as const).map(
                  (s) => (
                    <li key={s} className="flex items-center gap-1.5">
                      <span
                        className="dot"
                        style={{ background: STATE_COLOR[s] }}
                        aria-hidden
                      />
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-faint">
                        {STATE_LABEL[s]}
                      </span>
                    </li>
                  ),
                )}
              </ul>
            </div>
          )}

          <p className="hud bottom-4 right-4 hidden sm:block">
            drag orbit · scroll zoom · click node
          </p>
        </>
      )}
    </div>
  );
}
