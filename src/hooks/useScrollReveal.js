import { useEffect, useRef } from 'react';

export function useScrollReveal() {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) entry.target.classList.add('visible');
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
    );

    const revealEls = el.querySelectorAll('.reveal');
    revealEls.forEach((node) => observer.observe(node));
    return () => revealEls.forEach((node) => observer.unobserve(node));
  }, []);

  return ref;
}
