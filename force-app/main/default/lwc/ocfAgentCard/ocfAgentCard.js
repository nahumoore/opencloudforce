import { LightningElement, api } from 'lwc';

export default class AgentCard extends LightningElement {
    @api agent;
    @api cardIndex;

    /**
     * Get card animation delay based on index
     */
    get cardStyle() {
        const delay = (this.cardIndex || 0) * 0.1;
        return `animation-delay: ${delay}s`;
    }

    /**
     * Get first letter of agent name for avatar
     */
    get agentInitial() {
        return this.agent?.Name?.charAt(0)?.toUpperCase() || 'A';
    }

    /**
     * Get truncated description
     */
    get truncatedDescription() {
        const desc = this.agent?.OCF_Description__c || 'No description available';
        return desc.length > 140 ? desc.substring(0, 140) + '...' : desc;
    }

    /**
     * Get model display name
     */
    get modelDisplay() {
        const model = this.agent?.OCF_OpenRouter_Model__c || '';
        // Extract readable model name (e.g., "mistralai/ministral-8b" -> "Ministral 8B")
        const parts = model.split('/');
        if (parts.length > 1) {
            return parts[1].replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        }
        return model.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Unknown Model';
    }

    /**
     * Handle card click
     */
    handleClick() {
        // Dispatch custom event to parent
        const event = new CustomEvent('agentselect', {
            detail: {
                agentId: this.agent.Id,
                agentName: this.agent.Name
            }
        });
        this.dispatchEvent(event);
    }
}
