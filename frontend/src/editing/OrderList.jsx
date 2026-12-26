import React, { useEffect, useRef, useState } from 'react';
import { moveItem } from './guideDraft.js';

export default function OrderList({ items, onOrder, onTransfer, children, actions, className = '', label }) {
  const list = useRef(null);
  const drag = useRef(null);
  const [message, setMessage] = useState('');
  useEffect(() => () => reset(), []);
  if (!onOrder || (!actions && !onTransfer && items.length < 2))
    return <div className={className}>{children}</div>;
  const name = (item) => item.name || item.label || item.alt;
  function reset() {
    const current = drag.current;
    if (!current) return;
    cancelAnimationFrame(current.frame);
    current.row.removeAttribute('data-moving');
    current.target?.removeAttribute('data-drop');
    drag.current = null;
  }
  function move(from, to) {
    if (from === to || to < 0 || to >= items.length) return;
    try {
      onOrder(moveItem(items, from, to));
      setMessage(name(items[from]) + ' moved to position ' + (to + 1) + '.');
    } catch (error) {
      setMessage(error.message);
    }
  }
  function mark() {
    const current = drag.current;
    if (!current) return;
    const { x, y, from, row } = current;
    current.target?.removeAttribute('data-drop');
    current.destination = from;
    current.group = undefined;
    if (onTransfer && items[from].type === 'Boulder') {
      const group = document.elementFromPoint(x, y)?.closest('[data-drop-group]');
      if (group && group.dataset.dropGroup !== items[from].rockId) {
        current.target = group;
        current.group = group.dataset.dropGroup;
        group.dataset.drop = 'group';
        return;
      }
    }
    const bounds = list.current.getBoundingClientRect();
    if (x < bounds.left - 20 || x > bounds.right + 20 || y < bounds.top - 30 || y > bounds.bottom + 30)
      return;
    const rows = [...list.current.querySelectorAll(':scope > .order-row')];
    const index = rows.findIndex((node) => node.getBoundingClientRect().bottom >= y);
    const target = rows[index < 0 ? rows.length - 1 : index];
    if (!target || target === row) return;
    const rect = target.getBoundingClientRect();
    // In the middle of a row take its position, in either direction.
    const after = y > rect.top + rect.height * (index > from ? 0.3 : 0.7);
    current.destination = index < 0 ? rows.length - 1 : index + Number(after) - Number(index > from);
    if (current.destination !== from) {
      current.target = target;
      target.dataset.drop = after ? 'after' : 'before';
    }
  }
  function autoScroll() {
    const current = drag.current;
    if (!current) return;
    const el = list.current;
    const rect = el.getBoundingClientRect();
    const scrollable = el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY === 'auto';
    const top = scrollable ? rect.top + 28 : 55;
    const bottom = scrollable ? rect.bottom - 28 : innerHeight - 55;
    const delta = current.y < top ? -12 : current.y > bottom ? 12 : 0;
    if (delta) {
      (scrollable ? el : window).scrollBy(0, delta);
      mark();
    }
    current.frame = requestAnimationFrame(autoScroll);
  }
  function point(event) {
    const current = drag.current;
    if (!current || event.pointerId !== current.id) return;
    current.x = event.clientX;
    current.y = event.clientY;
    if (!current.frame && Math.abs(current.y - current.start) >= 4) {
      current.row.dataset.moving = 'true';
      current.frame = requestAnimationFrame(autoScroll);
    }
    if (current.frame) mark();
  }
  return (
    <div ref={list} className={'order-list ' + className} aria-label={label}>
      {React.Children.map(children, (child, index) => {
        const transferable = onTransfer && items[index].type === 'Boulder';
        const title = 'Reorder ' + name(items[index]);
        return (
          <div className="order-row" data-actions={actions ? true : undefined}>
            {(items.length > 1 || transferable) && (
              <button
                type="button"
                className="drag-grip"
                title={
                  transferable ? 'Drag onto a boulder or + Add boulder' : 'Drag to reorder or use ↑ and ↓'
                }
                aria-label={title}
                onPointerDown={(event) => {
                  if (event.button !== 0 || !event.isPrimary) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  drag.current = {
                    id: event.pointerId,
                    from: index,
                    row: event.currentTarget.parentElement,
                    start: event.clientY,
                  };
                }}
                onPointerMove={point}
                onPointerCancel={reset}
                onLostPointerCapture={reset}
                onPointerUp={(event) => {
                  point(event);
                  const current = drag.current;
                  reset();
                  if (!current?.frame) return;
                  if (current.group !== undefined) onTransfer(items[current.from], current.group);
                  else move(current.from, current.destination);
                }}
                aria-keyshortcuts="ArrowUp ArrowDown"
                onKeyDown={(event) => {
                  if (event.key === 'Escape') reset();
                  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
                  event.preventDefault();
                  move(index, index + (event.key === 'ArrowUp' ? -1 : 1));
                }}
              >
                <svg width="16" height="22" viewBox="0 0 16 22" fill="currentColor" aria-hidden="true">
                  {[5, 11, 17].map((y) => (
                    <g key={y}>
                      <circle cx="5" cy={y} r="1.7" />
                      <circle cx="11" cy={y} r="1.7" />
                    </g>
                  ))}
                </svg>
              </button>
            )}
            {child}
            {actions?.(items[index], index)}
          </div>
        );
      })}
      {message && <small role="status">{message}</small>}
    </div>
  );
}
