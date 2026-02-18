import { LightningElement, api } from 'lwc';

export default class AiToolExecution extends LightningElement {
    @api message;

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
}
