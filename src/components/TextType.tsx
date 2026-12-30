"use client";

import React, { useEffect, useState } from "react";

interface TextTypeProps {
  text: string[];
  typingSpeed?: number;
  pauseDuration?: number;
  deletingSpeed?: number;
  deleteMode?: "backspace" | "word";
  typeEffect?: "fade" | "none";
  mistakes?: number;
  cursorStyle?: "bar" | "block" | "underscore";
  cursorGlide?: boolean;
  showCursor?: boolean;
  className?: string;
}

const NEARBY_KEYS = "abcdefghijklmnopqrstuvwxyz";

export default function TextType({
  text,
  typingSpeed = 75,
  pauseDuration = 1500,
  deletingSpeed = 50,
  deleteMode = "backspace",
  typeEffect = "fade",
  mistakes = 0,
  cursorStyle = "bar",
  cursorGlide = true,
  showCursor = true,
  className = "",
}: TextTypeProps) {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [displayed, setDisplayed] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [typoChar, setTypoChar] = useState<string | null>(null);

  const safePhrases = text.length > 0 ? text : [""];
  const currentPhrase = safePhrases[phraseIndex % safePhrases.length];

  useEffect(() => {
    setPhraseIndex(0);
    setDisplayed("");
    setIsDeleting(false);
    setTypoChar(null);
  }, [safePhrases.join("|")]);

  useEffect(() => {
    if (typoChar !== null) {
      const t = setTimeout(() => {
        setTypoChar(null);
      }, Math.max(90, typingSpeed * 1.4));
      return () => clearTimeout(t);
    }

    if (!isDeleting && displayed === currentPhrase) {
      const t = setTimeout(() => setIsDeleting(true), pauseDuration);
      return () => clearTimeout(t);
    }

    if (isDeleting && displayed === "") {
      setIsDeleting(false);
      setPhraseIndex((prev) => (prev + 1) % safePhrases.length);
      return;
    }

    const delay = isDeleting ? deletingSpeed : typingSpeed;
    const t = setTimeout(() => {
      if (isDeleting) {
        if (deleteMode === "word") {
          const trimmed = displayed.trimEnd();
          const lastSpace = trimmed.lastIndexOf(" ");
          setDisplayed(lastSpace >= 0 ? trimmed.slice(0, lastSpace + 1) : "");
        } else {
          setDisplayed(currentPhrase.slice(0, displayed.length - 1));
        }
      } else {
        const nextIdx = displayed.length;
        if (
          mistakes > 0 &&
          nextIdx > 1 &&
          nextIdx < currentPhrase.length - 1 &&
          Math.random() < mistakes * 0.12
        ) {
          const randChar =
            NEARBY_KEYS[Math.floor(Math.random() * NEARBY_KEYS.length)];
          setTypoChar(randChar);
        } else {
          setDisplayed(currentPhrase.slice(0, nextIdx + 1));
        }
      }
    }, delay);

    return () => clearTimeout(t);
  }, [
    currentPhrase,
    deleteMode,
    deletingSpeed,
    displayed,
    isDeleting,
    mistakes,
    pauseDuration,
    safePhrases.length,
    typoChar,
    typingSpeed,
  ]);

  const renderedText = typoChar !== null ? displayed + typoChar : displayed;

  return (
    <span className={`inline-flex items-baseline ${className}`}>
      <span
        className={
          typeEffect === "fade" ? "transition-opacity duration-150" : undefined
        }
      >
        {renderedText}
      </span>
      {showCursor && (
        <span
          aria-hidden="true"
          className={`inline-block ml-1 bg-blue-600 dark:bg-blue-400 animate-pulse ${
            cursorGlide ? "transition-all duration-100 ease-out" : ""
          } ${
            cursorStyle === "bar"
              ? "w-[3px] h-[0.9em] translate-y-[0.08em] rounded-full"
              : cursorStyle === "block"
              ? "w-[0.55em] h-[0.95em] translate-y-[0.08em] opacity-75"
              : "w-[0.55em] h-[3px] translate-y-[0.12em]"
          }`}
        />
      )}
    </span>
  );
}
