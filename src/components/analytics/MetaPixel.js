"use client";

import { useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";

/**
 * Meta (Facebook/Instagram) Pixel. Loaded only when a Pixel ID is set in Admin → Settings → Marketing.
 * Product events send content_ids = our Product.id, the same "id" used in the Meta catalogue feed,
 * so Meta can match pixel events to catalogue items (dynamic ads / retargeting).
 */
export default function MetaPixel({ pixelId }) {
  const pathname = usePathname();
  const first = useRef(true);

  // PageView on client-side navigations (the first one is sent by the base code below)
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.fbq?.("track", "PageView");
  }, [pathname]);

  if (!/^\d{5,20}$/.test(pixelId || "")) return null;
  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${pixelId}');fbq('track','PageView');`}
    </Script>
  );
}

/** Send a standard Meta Pixel event (no-op when the pixel isn't installed). */
export function trackPixel(event, params, eventID) {
  if (typeof window === "undefined" || !window.fbq) return;
  window.fbq("track", event, params, eventID ? { eventID } : undefined);
}

/**
 * Fire one Pixel event when mounted (e.g. ViewContent on a product page).
 * onceKey: fire at most once per browser for that key (e.g. Purchase per order number).
 */
export function PixelEvent({ event, params, eventID, onceKey }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    if (onceKey) {
      try {
        if (localStorage.getItem(`px:${onceKey}`)) return;
      } catch {}
    }
    // fbq loads afterInteractive; retry briefly until it's there
    let tries = 0;
    const fire = () => {
      if (window.fbq) {
        sent.current = true;
        trackPixel(event, params, eventID);
        if (onceKey) {
          try {
            localStorage.setItem(`px:${onceKey}`, "1");
          } catch {}
        }
      } else if (++tries < 20) setTimeout(fire, 300);
    };
    fire();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
