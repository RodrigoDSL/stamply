import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { createElement, forwardRef, Fragment, type ReactNode } from "react";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// Animações não importam nos testes: motion.div vira div e AnimatePresence troca na hora.
vi.mock("framer-motion", () => {
  const strip = ({ initial, animate, exit, transition, whileHover, whileTap, layout, layoutId, variants, ...rest }: Record<string, unknown>) => rest;
  const cache = new Map<string, unknown>();
  const motion = new Proxy({}, {
    get: (_t, tag: string) => {
      if (!cache.has(tag)) cache.set(tag, forwardRef((p: Record<string, unknown>, ref) => createElement(tag, { ...strip(p), ref })));
      return cache.get(tag);
    }
  });
  return { motion, useReducedMotion: () => true, AnimatePresence: ({ children }: { children: ReactNode }) => createElement(Fragment, null, children) };
});
