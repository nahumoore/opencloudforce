import { LightningElement, track, wire } from 'lwc';
import getActiveAgents from '@salesforce/apex/OCF_AgentController.getActiveAgents';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';

export default class AgentHub extends LightningElement {
    @track agents = [];
    @track selectedAgent = null;
    @track isLoading = true;
    @track error = null;

    /**
     * Wire to fetch active agents
     */
    @wire(getActiveAgents)
    wiredAgents({ error, data }) {
        this.isLoading = true;
        if (data) {
            this.agents = data;
            this.error = null;
            this.isLoading = false;
        } else if (error) {
            this.error = error;
            this.agents = [];
            this.isLoading = false;
            this.showErrorToast('Error loading agents', error.body?.message || error.message);
        }
    }

    /**
     * Check if we're in agent selection view
     */
    get isSelectingAgent() {
        return !this.selectedAgent;
    }

    /**
     * Check if we're in chat view
     */
    get isInChat() {
        return !!this.selectedAgent;
    }

    /**
     * Check if there are agents available
     */
    get hasAgents() {
        return this.agents && this.agents.length > 0;
    }

    /**
     * Handle agent selection
     */
    handleAgentSelect(event) {
        const agentId = event.detail.agentId;
        const agent = this.agents.find(a => a.Id === agentId);

        if (agent) {
            this.selectedAgent = agent;
        }
    }

    /**
     * Handle back to agent selection
     */
    handleBackToHub() {
        this.selectedAgent = null;
    }

    /**
     * Show error toast
     */
    showErrorToast(title, message) {
        this.dispatchEvent(
            new ShowToastEvent({
                title: title,
                message: message,
                variant: 'error'
            })
        );
    }
}
