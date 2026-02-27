import { useEffect, useRef } from 'react';

export function useScrollReveal() {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting) return;
        const section = entry.target;
        const revealEls = section.querySelectorAll('.reveal');
        revealEls.forEach((node) => node.classList.add('visible'));
        observer.unobserve(section);
      },
      { threshold: 0.1, rootMargin: '0px 0px -20px 0px' }
    );

    observer.observe(el);
    return () => observer.unobserve(el);
  }, []);

  return ref;
}
