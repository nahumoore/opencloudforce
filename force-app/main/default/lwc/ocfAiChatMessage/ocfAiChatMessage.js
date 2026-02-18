import { LightningElement, api } from 'lwc';

export default class AiChatMessage extends LightningElement {
    @api message;

    /**
     * Returns CSS class based on message role
     */
    get messageClass() {
        const baseClass = 'slds-chat-message';
        return this.message.role === 'user'
            ? `${baseClass} ${baseClass}--outbound`
            : `${baseClass} ${baseClass}--inbound`;
    }

    /**
     * Formats timestamp for display
     */
    get formattedTimestamp() {
        if (!this.message.timestamp) {
            return '';
        }

        const date = new Date(this.message.timestamp);
        return date.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    /**
     * Lifecycle hook - render content after component mounts
     */
    renderedCallback() {
        this.renderMessage();
    }

    /**
     * Renders message content with markdown formatting
     * Uses lwc:dom="manual" for dynamic content
     */
    renderMessage() {
        const contentDiv = this.template.querySelector('.slds-text-longform');
        if (contentDiv && this.message.content) {
            contentDiv.innerHTML = this.parseMarkdown(this.message.content);
        }
    }

    /**
     * Comprehensive markdown parser
     * Supports: headings, tables, lists, code blocks, inline formatting
     */
    parseMarkdown(text) {
        if (!text) return '';

        let html = text;

        // Escape HTML to prevent XSS
        html = this.escapeHtml(html);

        // Code blocks (before other processing)
        html = html.replace(/```(\w+)?\n([\s\S]*?)```/g, (_match, lang, code) => {
            return `<pre><code class="language-${lang || 'text'}">${code.trim()}</code></pre>`;
        });

        // Inline code
        html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

        // Headers (h1-h6)
        html = html.replace(/^######\s+(.+)$/gm, '<h6>$1</h6>');
        html = html.replace(/^#####\s+(.+)$/gm, '<h5>$1</h5>');
        html = html.replace(/^####\s+(.+)$/gm, '<h4>$1</h4>');
        html = html.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');
        html = html.replace(/^##\s+(.+)$/gm, '<h2>$1</h2>');
        html = html.replace(/^#\s+(.+)$/gm, '<h1>$1</h1>');

        // Tables
        html = this.parseTables(html);

        // Unordered lists
        html = this.parseUnorderedLists(html);

        // Ordered lists
        html = this.parseOrderedLists(html);

        // Bold (before italic to handle ** vs *)
        html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        html = html.replace(/__(.+?)__/g, '<strong>$1</strong>');

        // Italic
        html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
        html = html.replace(/_(.+?)_/g, '<em>$1</em>');

        // Strikethrough
        html = html.replace(/~~(.+?)~~/g, '<del>$1</del>');

        // Links
        html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

        // Horizontal rules
        html = html.replace(/^---$/gm, '<hr>');
        html = html.replace(/^\*\*\*$/gm, '<hr>');

        // Blockquotes
        html = html.replace(/^>\s+(.+)$/gm, '<blockquote>$1</blockquote>');

        // Line breaks (preserve spacing)
        html = html.replace(/\n\n/g, '</p><p>');
        html = html.replace(/\n/g, '<br>');

        // Wrap in paragraph if not already wrapped
        if (!html.startsWith('<')) {
            html = `<p>${html}</p>`;
        }

        return html;
    }

    /**
     * Parse markdown tables
     */
    parseTables(text) {
        const lines = text.split('\n');
        let result = [];
        let inTable = false;
        let tableRows = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();

            // Check if this is a table row
            if (line.startsWith('|') && line.endsWith('|')) {
                // Check if next line is separator
                const nextLine = lines[i + 1]?.trim();
                const isSeparator = nextLine && /^\|[\s\-:|]+\|$/.test(nextLine);

                if (isSeparator && !inTable) {
                    // Start of table (header row)
                    inTable = true;
                    const headers = line.split('|').filter(cell => cell.trim()).map(cell => cell.trim());
                    tableRows.push(`<thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>`);
                    i++; // Skip separator line
                } else if (inTable) {
                    // Table data row
                    const cells = line.split('|').filter(cell => cell.trim()).map(cell => cell.trim());
                    tableRows.push(`<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`);
                }
            } else if (inTable) {
                // End of table
                tableRows.push('</tbody>');
                result.push(`<table class="markdown-table">${tableRows.join('')}</table>`);
                tableRows = [];
                inTable = false;
                result.push(line);
            } else {
                result.push(line);
            }
        }

        // Close any open table
        if (inTable) {
            tableRows.push('</tbody>');
            result.push(`<table class="markdown-table">${tableRows.join('')}</table>`);
        }

        return result.join('\n');
    }

    /**
     * Parse unordered lists
     */
    parseUnorderedLists(text) {
        const lines = text.split('\n');
        let result = [];
        let inList = false;
        let listItems = [];

        for (const line of lines) {
            const trimmed = line.trim();
            const match = trimmed.match(/^[\*\-\+]\s+(.+)$/);

            if (match) {
                if (!inList) {
                    inList = true;
                }
                listItems.push(`<li>${match[1]}</li>`);
            } else {
                if (inList) {
                    result.push(`<ul>${listItems.join('')}</ul>`);
                    listItems = [];
                    inList = false;
                }
                result.push(line);
            }
        }

        if (inList) {
            result.push(`<ul>${listItems.join('')}</ul>`);
        }

        return result.join('\n');
    }

    /**
     * Parse ordered lists
     */
    parseOrderedLists(text) {
        const lines = text.split('\n');
        let result = [];
        let inList = false;
        let listItems = [];

        for (const line of lines) {
            const trimmed = line.trim();
            const match = trimmed.match(/^\d+\.\s+(.+)$/);

            if (match) {
                if (!inList) {
                    inList = true;
                }
                listItems.push(`<li>${match[1]}</li>`);
            } else {
                if (inList) {
                    result.push(`<ol>${listItems.join('')}</ol>`);
                    listItems = [];
                    inList = false;
                }
                result.push(line);
            }
        }

        if (inList) {
            result.push(`<ol>${listItems.join('')}</ol>`);
        }

        return result.join('\n');
    }

    /**
     * Escape HTML to prevent XSS attacks
     */
    escapeHtml(text) {
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return text.replace(/[&<>"']/g, m => map[m]);
    }
}
