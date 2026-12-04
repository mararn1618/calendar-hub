import { element } from './dom.js';
import { webUrl } from './web-url.js';

const teamsHosts = new Set(['teams.microsoft.com', 'teams.cloud.microsoft', 'teams.live.com']);
const noteTags = new Set(['b', 'blockquote', 'br', 'div', 'em', 'i', 'li', 'ol', 'p', 'pre', 'strong', 'u', 'ul']);
const hiddenTags = new Set(['iframe', 'math', 'object', 'script', 'style', 'svg', 'template', 'title']);
const noteMarkup = /<\/?(?:a|b|blockquote|body|br|div|em|html|i|li|ol|p|pre|span|strong|table|u|ul)(?=[\s/>])/i;

function meetingLabel(url) {
  const outlook = 'safelinks.protection.outlook.com';
  if (url.hostname === outlook || url.hostname.endsWith('.' + outlook)) {
    url = webUrl(url.searchParams.get('url'));
  }
  if (url?.protocol !== 'https:') return;
  if (teamsHosts.has(url.hostname) && /^\/(?:l\/meetup-join|meet)\/.+/i.test(url.pathname)) return 'Join Teams meeting';
  if (url.hostname === 'meet.google.com' && /^\/(?:[a-z]{3}-[a-z]{4}-[a-z]{3}|lookup\/[^/]+)\/?$/i.test(url.pathname)) {
    return 'Join Google Meet';
  }
}

function externalLink(url, openLink, label = url.href) {
  const link = element('a', '', label);
  link.href = url.href;
  link.addEventListener('click', event => {
    event.preventDefault();
    openLink(url.href);
  });
  return link;
}

function appendLinkedText(target, text, makeLink) {
  let from = 0;
  for (const match of text.matchAll(/\bhttps?:\/\/[^\s<>"']+/gi)) {
    let address = match[0].replace(/[.,:;!?]+$/, '');
    const parens = (address.match(/\)/g)?.length ?? 0) - (address.match(/\(/g)?.length ?? 0);
    if (parens > 0 && address.endsWith(')')) address = address.replace(/\)+$/, end => end.slice(parens));
    const url = webUrl(address);
    if (!url) continue;
    target.append(text.slice(from, match.index), makeLink(url, address));
    from = match.index + address.length;
  }
  target.append(text.slice(from));
}

function appendNoteMarkup(target, source, makeLink) {
  for (const node of source.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      appendLinkedText(target, node.textContent, makeLink);
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || hiddenTags.has(node.localName)) continue;
    const url = node.localName === 'a' ? webUrl(node.getAttribute('href')) : undefined;
    if (url) {
      target.append(makeLink(url, node.textContent.trim() || url.href));
      continue;
    }
    const copy = noteTags.has(node.localName) ? element(node.localName) : target;
    appendNoteMarkup(copy, node, makeLink);
    if (copy !== target) target.append(copy);
  }
}

function field(label, content) {
  const section = element('div', 'appointment-field');
  section.append(element('div', 'field-label', label), content);
  return section;
}

function noteField(label, notes, makeLink, plainText) {
  const content = element('div', 'appointment-text');
  const html = !plainText && noteMarkup.test(notes);
  if (html) {
    const template = element('template');
    template.innerHTML = notes;
    appendNoteMarkup(content, template.content, makeLink);
  } else {
    content.classList.add('appointment-plain-text');
    appendLinkedText(content, notes, makeLink);
  }
  const text = content.textContent.trim();
  if (!text) return;
  const lines = html ? content.querySelectorAll('br, li, p, div').length : text.split(/\r?\n/).length;
  if (text.length <= 320 && lines <= 5) return field(label, content);

  const disclosure = element('details', 'appointment-notes');
  const summary = element('summary', '', 'Show more');
  disclosure.append(summary, content);
  disclosure.addEventListener('toggle', () => { summary.textContent = disclosure.open ? 'Show less' : 'Show more'; });
  return field(label, disclosure);
}

export function itemDetails({ location, notes, links = [] }, openLink, { task = false } = {}) {
  const panel = element('section', 'appointment-details');
  panel.setAttribute('aria-label', task ? 'Task details' : 'Appointment details');
  const meetings = new Map();
  const otherLinks = new Map();
  function rememberMeeting(url) {
    if (task) return false;
    const label = meetingLabel(url);
    if (!label) return false;
    if (!meetings.has(label)) meetings.set(label, url);
    return meetings.get(label).href === url.href;
  }
  function makeLink(url, label) {
    rememberMeeting(url);
    return externalLink(url, openLink, label);
  }

  for (const address of links) {
    const url = webUrl(address);
    if (url && !rememberMeeting(url)) otherLinks.set(url.href, url);
  }
  if (location) {
    const place = element('div', 'appointment-text appointment-plain-text');
    appendLinkedText(place, location, makeLink);
    panel.append(field('Location', place));
  }
  if (otherLinks.size) {
    const content = element('div', 'appointment-other-links');
    for (const url of otherLinks.values()) content.append(externalLink(url, openLink));
    panel.append(field('Links', content));
  }
  const note = notes && noteField(task ? 'Description' : 'Notes', notes, makeLink, task);
  if (note) panel.append(note);
  if (meetings.size) {
    const actions = element('div', 'appointment-join-links');
    for (const [label, url] of meetings) actions.append(externalLink(url, openLink, label));
    panel.prepend(actions);
  }
  if (panel.childElementCount) return panel;
}
