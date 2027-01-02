import React, { useEffect, useRef, useState } from 'react';

const OVERSCAN = 8;

function findScroller(element) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = window.getComputedStyle(node);
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return document.documentElement;
}

// Renders only the visible rows of a fixed-height list.
export default function VirtualList({ items, rowHeight, renderItem, getKey, className = '' }) {
  const listRef = useRef(null);
  const [range, setRange] = useState({ start: 0, end: 30 });

  useEffect(() => {
    const list = listRef.current;
    const scroller = findScroller(list);
    const target = scroller === document.documentElement ? window : scroller;

    const update = () => {
      const viewportTop = scroller === document.documentElement ? 0 : scroller.getBoundingClientRect().top;
      const offset = viewportTop - list.getBoundingClientRect().top;
      const start = Math.max(0, Math.floor(offset / rowHeight) - OVERSCAN);
      const end = Math.max(start, Math.ceil((offset + scroller.clientHeight) / rowHeight) + OVERSCAN);
      setRange((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };

    update();
    target.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    return () => {
      target.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [items.length, rowHeight]);

  const start = Math.min(range.start, items.length);

  return (
    <div ref={listRef} role="list" className={`relative ${className}`} style={{ height: items.length * rowHeight }}>
      {items.slice(start, range.end).map((item, i) => (
        <div
          key={getKey(item, start + i)}
          role="listitem"
          aria-setsize={items.length}
          aria-posinset={start + i + 1}
          className="absolute inset-x-0"
          style={{ top: (start + i) * rowHeight, height: rowHeight }}
        >
          {renderItem(item, start + i)}
        </div>
      ))}
    </div>
  );
}