/*
 * Safe DOM creation helpers.
 * All file-derived text MUST be inserted via textContent / createTextNode — never innerHTML.
 */
(function initDom(globalObj) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function applyAttrs(node, attrs) {
    if (!attrs) return;
    Object.keys(attrs).forEach((key) => {
      const val = attrs[key];
      if (val === undefined || val === null || val === false) return;
      if (key === 'className') {
        node.setAttribute('class', val);
      } else if (key === 'text') {
        node.textContent = String(val);
      } else if (key === 'dataset' && typeof val === 'object') {
        Object.keys(val).forEach((dKey) => {
          if (val[dKey] !== undefined && val[dKey] !== null) {
            node.dataset[dKey] = String(val[dKey]);
          }
        });
      } else if (key.startsWith('on') && typeof val === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (val === true) {
        node.setAttribute(key, '');
      } else {
        node.setAttribute(key, String(val));
      }
    });
  }

  function appendChildren(node, children) {
    if (!children) return;
    const list = Array.isArray(children) ? children : [children];
    list.forEach((child) => {
      if (child === undefined || child === null || child === false) return;
      if (typeof child === 'string' || typeof child === 'number') {
        node.appendChild(document.createTextNode(String(child)));
      } else {
        node.appendChild(child);
      }
    });
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    applyAttrs(node, attrs);
    appendChildren(node, children);
    return node;
  }

  function svgEl(tag, attrs, children) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach((key) => {
        const val = attrs[key];
        if (val === undefined || val === null || val === false) return;
        if (key === 'text') {
          node.textContent = String(val);
        } else if (key === 'className') {
          node.setAttribute('class', val);
        } else if (key.startsWith('on') && typeof val === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), val);
        } else {
          node.setAttribute(key, String(val));
        }
      });
    }
    appendChildren(node, children);
    return node;
  }

  function clear(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function createBadge(text, variant, symbol) {
    const children = [];
    if (symbol) {
      children.push(el('span', { className: 'badge-symbol', 'aria-hidden': 'true', text: symbol }));
    }
    children.push(el('span', { text }));
    return el('span', { className: 'badge badge--' + variant }, children);
  }

  globalObj.FilingsStory = globalObj.FilingsStory || {};
  globalObj.FilingsStory.DOM = {
    el,
    svgEl,
    clear,
    createBadge,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
