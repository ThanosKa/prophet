export function observeSentinel({
  onIntersect,
  rootSelector,
}: {
  onIntersect: (() => void) | undefined;
  rootSelector?: string;
  rerunKey?: unknown;
}) {
  let observer: IntersectionObserver | null = null;

  return (node: HTMLElement | null) => {
    observer?.disconnect();
    observer = null;
    if (!node || !onIntersect) return;

    observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onIntersect();
      },
      {
        root: rootSelector ? node.closest(rootSelector) : null,
        threshold: 0.1,
      },
    );
    observer.observe(node);
  };
}
