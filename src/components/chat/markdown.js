import MarkdownIt from "markdown-it";

// This is the only HTML passed to v-html. Pip replies may include untrusted
// calendar text. Disable raw HTML and never load remote images automatically.
const markdown = new MarkdownIt({ html: false, breaks: true, linkify: true });
markdown.validateLink = (href) => {
  if (!/^https?:\/\//i.test(href)) return false;
  try {
    const url = new URL(href);
    return !url.username && !url.password;
  } catch {
    return false;
  }
};
const rules = markdown.renderer.rules;
rules.image = (tokens, index) => markdown.utils.escapeHtml(tokens[index].content);
rules.link_open = (tokens, index, options, _, renderer) => {
  tokens[index].attrSet("target", "_blank");
  tokens[index].attrSet("rel", "noopener noreferrer nofollow");
  return renderer.renderToken(tokens, index, options);
};
rules.table_open = () => '<div class="reply-table" tabindex="0"><table>';
rules.table_close = () => "</table></div>";

export function renderReply(body) {
  return markdown.render(body);
}
