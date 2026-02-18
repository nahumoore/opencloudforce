import { LightningElement, api, track } from 'lwc';

export default class AiToolExecution extends LightningElement {
    @api message;
    @track _isExpanded = false;

    // ── Expand / collapse ──────────────────────────────────────────────────

    get isExpanded() {
        // Auto-expand while waiting for the user to confirm
        if (this.showConfirmation) {
            return true;
        }
        return this._isExpanded;
    }

    toggleExpanded() {
        // Don't allow collapsing while confirmation is pending
        if (!this.showConfirmation) {
            this._isExpanded = !this._isExpanded;
        }
    }

    get chevronClass() {
        return this._isExpanded ? 'tool-chevron rotated' : 'tool-chevron';
    }

    // ── Status state helpers ───────────────────────────────────────────────

    /** True when paused, waiting for the user to confirm or deny */
    get showConfirmation() {
        return this.message?.requiresConfirmation === true && this.message?.isExecuting === true;
    }

    /** True when the tool is actively running (post-confirmation or no confirmation needed) */
    get showExecuting() {
        return !this.message?.requiresConfirmation && this.message?.isExecuting === true;
    }

    /** True when execution completed successfully */
    get showDone() {
        return this.message?.isExecuting === false && !this.message?.wasDenied;
    }

    /** True when the user denied execution */
    get showDenied() {
        return this.message?.wasDenied === true;
    }

    // ── Visual variants ────────────────────────────────────────────────────

    get toolCardClass() {
        if (this.showConfirmation) return 'tool-card awaiting-confirmation';
        if (this.showDenied) return 'tool-card denied';
        return 'tool-card';
    }

    get toolHeaderLabel() {
        if (this.showDenied) return 'Tool Denied';
        return 'Tool Execution';
    }

    // ── Content helpers ────────────────────────────────────────────────────

    get primaryToolName() {
        const calls = this.message?.toolCalls || [];
        if (calls.length === 0) return 'Unknown Tool';
        const first = calls[0].function?.name || 'Unknown Tool';
        return calls.length > 1 ? `${first} +${calls.length - 1}` : first;
    }

    get toolCallsList() {
        return (this.message?.toolCalls || []).map(tc => {
            const argsStr = tc.function?.arguments || '';
            let formatted = argsStr;
            let hasArgs = false;

            try {
                const parsed = JSON.parse(argsStr);
                if (parsed && Object.keys(parsed).length > 0) {
                    formatted = JSON.stringify(parsed, null, 2);
                    hasArgs = true;
                }
            } catch (e) {
                hasArgs = !!argsStr.trim();
                formatted = argsStr;
            }

            return {
                id: tc.id || tc.function?.name || String(Math.random()),
                name: tc.function?.name || 'Unknown Tool',
                formattedArgs: formatted,
                hasArgs
            };
        });
    }

    get formattedTimestamp() {
        if (!this.message?.timestamp) return '';
        const date = new Date(this.message.timestamp);
        return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }

    // ── Confirmation event handlers ────────────────────────────────────────

    handleConfirm(event) {
        event.stopPropagation();
        this.dispatchEvent(new CustomEvent('toolconfirm', { bubbles: true, composed: true }));
    }

    handleDeny(event) {
        event.stopPropagation();
        this.dispatchEvent(new CustomEvent('tooldeny', { bubbles: true, composed: true }));
    }
}
