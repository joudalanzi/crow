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
        observer.unobserve(section);
        requestAnimationFrame(() => {
          const revealEls = section.querySelectorAll('.reveal');
          revealEls.forEach((node) => node.classList.add('visible'));
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );

    observer.observe(el);
    return () => observer.unobserve(el);
  }, []);

  return ref;
}
