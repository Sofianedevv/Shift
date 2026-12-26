'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from './ui/icon';

/** Vidéo de la page de présentation : elle démarre, muette, quand on la voit et se met en pause. */
export function DemoVideo({
  name,
  label,
  caption,
  src,
  poster,
  width,
  height,
  hasSound = false,
  className,
}: {
  /** Complète « Lire » et « Mettre … en pause ». */
  name: string;
  label: string;
  /** Sans légende, le bouton de lecture n'apparaît qu'au clavier ; un clic sur la vidéo suffit. */
  caption?: string;
  src: string;
  poster: string;
  width: number;
  height: number;
  hasSound?: boolean;
  className: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  // Les navigateurs refusent de lancer seuls une vidéo sonore.
  const [muted, setMuted] = useState(true);
  const play = () => {
    // Le navigateur peut refuser la lecture (économie d'énergie) : le bouton propose alors « Lire ».
    video.current?.play().catch(() => {
      setPlaying(false);
    });
  };
  const toggle = () => {
    if (playing) video.current?.pause();
    else play();
  };
  // Pas d'attribut `autoPlay` : il ignorerait le réglage « réduire les animations ».
  useEffect(() => {
    if (!video.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        observer.disconnect();
        play();
      },
      { threshold: 0.4 },
    );
    observer.observe(video.current);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <figure className="grid justify-items-center gap-3">
      <video
        ref={video}
        src={src}
        poster={poster}
        width={width}
        height={height}
        muted={muted}
        loop
        playsInline
        preload="none"
        aria-label={label}
        className={`border-line bg-card h-auto shadow-[0_8px_24px_rgb(17_24_39/0.08)] ${className}`}
        onClick={toggle}
        onPlay={() => {
          setPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
        }}
      />
      <figcaption className="text-soft flex items-center gap-2 text-[13px]">
        {caption}
        <button
          type="button"
          aria-label={playing ? `Mettre ${name} en pause` : `Lire ${name}`}
          className={`button button-quiet size-8 px-0 ${caption === undefined ? 'not-focus-visible:sr-only' : ''}`}
          onClick={toggle}
        >
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        {hasSound && (
          <button
            type="button"
            className="button h-8"
            onClick={() => {
              setMuted(!muted);
            }}
          >
            {muted ? 'Activer le son' : 'Couper le son'}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
