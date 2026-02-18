import getAgentTools from '@salesforce/apex/OCF_AgentController.getAgentTools';
import executeTool from '@salesforce/apex/OCF_AgentToolExecutor.executeTool';
import apiEndpoint from '@salesforce/label/c.OCF_OpenRouter_API_Endpoint';
import apiKey from '@salesforce/label/c.OCF_OpenRouter_API_Key';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { api, LightningElement, track } from 'lwc';

export default class AiAgentChat extends LightningElement {
    _agent; // Private property for agent
    @track messages = [];
    @track userInput = '';
    @track errorMessage = '';
    @track isProcessing = false;
    @track agentTools = []; // Tools available for this agent
    @track pendingToolCalls = []; // Tool calls waiting to be executed

    // OCF_OpenRouter API configuration
    openRouterApiKey = apiKey;
    apiEndpoint = apiEndpoint;

    /**
     * Get agent name for display
     */
    get agentName() {
        return this.agent?.Name || 'AI Assistant';
    }

    /**
     * Get agent description
     */
    get agentDescription() {
        return this.agent?.OCF_Description__c || '';
    }

    /**
     * Get agent initial for avatar
     */
    get agentInitial() {
        return this.agentName?.charAt(0)?.toUpperCase() || 'A';
    }

    /**
     * Get OCF_OpenRouter model from agent config
     */
    get openRouterModel() {
        return this.agent?.OCF_OpenRouter_Model__c || 'mistralai/ministral-8b';
    }

    /**
     * Get temperature from agent config
     */
    get temperature() {
        return this.agent?.OCF_Temperature__c || 0.7;
    }

    /**
     * Get max tokens from agent config
     */
    get maxTokens() {
        return this.agent?.OCF_Max_Tokens__c || 1500;
    }

    /**
     * Get custom instructions
     */
    get customInstructions() {
        return this.agent?.OCF_Custom_Instructions__c || '';
    }

    abortController = null;

    /**
     * Set chat view height based on actual top offset to account for Salesforce header
     */
    renderedCallback() {
        if (!this._chatHeightInitialized) {
            this._chatHeightInitialized = true;
            this._onResize = () => this._updateChatViewHeight();
            window.addEventListener('resize', this._onResize);
            this._updateChatViewHeight();
        }
    }

    disconnectedCallback() {
        if (this._onResize) {
            window.removeEventListener('resize', this._onResize);
        }
    }

    _updateChatViewHeight() {
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        requestAnimationFrame(() => {
            const chatView = this.template.querySelector('.chat-view');
            if (chatView) {
                const top = chatView.getBoundingClientRect().top;
                chatView.style.height = (window.innerHeight - top) + 'px';
            }
        });
    }

    /**
     * Watch for agent changes and fetch tools
     */
    @api
    set agent(value) {
        this._agent = value;
        if (value && value.Id) {
            this.fetchAgentTools(value.Id);
        }
    }

    get agent() {
        return this._agent;
    }

    /**
     * Check if agent has tools enabled
     */
    get hasToolsEnabled() {
        return this.agent?.OCF_Enable_Tools__c === true;
    }

    /**
     * Get visible messages (filter out hidden tool messages and empty content messages)
     */
    get visibleMessages() {
        return this.messages.filter(msg => {
            // Filter out hidden messages (tool messages)
            if (msg.hidden) {
                return false;
            }

            // Always show tool execution display messages
            if (msg.isToolExecution) {
                return true;
            }

            // Filter out messages with empty content unless they're currently streaming
            // (streaming messages start empty and get filled in)
            if (!msg.streaming && (!msg.content || msg.content.trim().length === 0)) {
                return false;
            }

            return true;
        });
    }

    /**
     * Check if there are any messages
     */
    get hasMessages() {
        return this.visibleMessages && this.visibleMessages.length > 0;
    }

    /**
     * Disable send button when processing or input is empty
     */
    get isSendDisabled() {
        return this.isProcessing || !this.userInput.trim();
    }

    /**
     * Handle input change
     */
    handleInputChange(event) {
        this.userInput = event.target.value;
        // Auto-resize textarea to fit content
        const textarea = event.target;
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, 200) + 'px';
    }

    /**
     * Handle Enter key to send (Shift+Enter for new line)
     */
    handleKeyDown(event) {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            this.handleSendMessage();
        }
    }

    /**
     * Handle scroll event
     */
    handleScroll() {
        // Could add auto-scroll logic here if needed
    }

    /**
     * Handle back to agent hub
     */
    handleBackToHub() {
        // Dispatch event to parent
        const event = new CustomEvent('backtohub');
        this.dispatchEvent(event);
    }

    /**
     * Fetch agent tools from Salesforce
     */
    async fetchAgentTools(agentId) {
        // Only fetch tools if agent has tools enabled
        if (!this.hasToolsEnabled) {
            this.agentTools = [];
            return;
        }

        try {
            const tools = await getAgentTools({ agentId });
            this.agentTools = tools || [];
            console.log('Loaded agent tools:', this.agentTools.length);
        } catch (error) {
            console.error('Error fetching agent tools:', error);
            this.agentTools = [];
        }
    }

    /**
     * Format agent tools for OCF_OpenRouter API (OpenAI format)
     */
    formatToolsForOpenRouter() {
        if (!this.hasToolsEnabled || !this.agentTools || this.agentTools.length === 0) {
            return null;
        }

        return this.agentTools.map(tool => {
            // Parse parameters schema
            let parametersSchema;
            try {
                parametersSchema = tool.OCF_Parameters_Schema__c
                    ? JSON.parse(tool.OCF_Parameters_Schema__c)
                    : { type: 'object', properties: {} };
            } catch (e) {
                console.error('Invalid parameters schema for tool:', tool.Name);
                parametersSchema = { type: 'object', properties: {} };
            }

            return {
                type: 'function',
                function: {
                    name: tool.OCF_Tool_Name__c || tool.Name,
                    description: tool.OCF_Description__c || 'No description provided',
                    parameters: parametersSchema
                }
            };
        });
    }

    /**
     * Execute tool calls and continue conversation
     */
    async executeToolCalls() {
        if (!this.pendingToolCalls || this.pendingToolCalls.length === 0) {
            this.isProcessing = false;
            this.abortController = null;
            return;
        }

        // Add a visible tool execution card so the user can see what the agent is doing
        const toolExecMsgId = this.generateMessageId();
        this.messages = [...this.messages, {
            id: toolExecMsgId,
            role: 'toolExecution',
            content: '',
            timestamp: new Date().toISOString(),
            streaming: false,
            isToolExecution: true,
            toolCalls: [...this.pendingToolCalls],
            isExecuting: true
        }];
        this.scrollToBottom();

        try {
            console.log('Executing tool calls:', this.pendingToolCalls);

            // Execute all tool calls
            const toolResults = [];
            for (const toolCall of this.pendingToolCalls) {
                const result = await this.executeSingleTool(toolCall);
                toolResults.push({
                    tool_call_id: toolCall.id,
                    role: 'tool',
                    name: toolCall.function.name,
                    content: result
                });
            }

            // Mark tool execution card as done
            this.messages = this.messages.map(msg => {
                if (msg.id === toolExecMsgId) {
                    return { ...msg, isExecuting: false };
                }
                return msg;
            });

            // Add tool results to conversation history (hidden from UI, only for LLM context)
            for (const toolResult of toolResults) {
                console.log('[TOOL RESULT] Adding to history:', JSON.stringify({
                    role: toolResult.role,
                    tool_call_id: toolResult.tool_call_id,
                    name: toolResult.name,
                    contentLength: toolResult.content ? toolResult.content.length : 0
                }));
                this.addMessage('tool', toolResult.content, false, {
                    tool_call_id: toolResult.tool_call_id,
                    name: toolResult.name,
                    hidden: true // Don't display tool messages in the UI
                });
            }

            // Clear pending tool calls
            this.pendingToolCalls = [];

            // Continue conversation with tool results
            await this.continueWithToolResults();

        } catch (error) {
            // Mark card as done even on error
            this.messages = this.messages.map(msg => {
                if (msg.id === toolExecMsgId) {
                    return { ...msg, isExecuting: false };
                }
                return msg;
            });
            console.error('Error executing tool calls:', error);
            this.handleError('Tool execution failed', error);
            this.isProcessing = false;
            this.abortController = null;
        }
    }

    /**
     * Execute a single tool call
     */
    async executeSingleTool(toolCall) {
        try {
            // Find the tool definition
            const toolDef = this.agentTools.find(t =>
                (t.OCF_Tool_Name__c || t.Name) === toolCall.function.name
            );

            if (!toolDef) {
                return JSON.stringify({
                    error: `Tool not found: ${toolCall.function.name}`
                });
            }

            // Parse arguments
            let parsedArgs = {};
            try {
                parsedArgs = JSON.parse(toolCall.function.arguments);
            } catch (e) {
                return JSON.stringify({
                    error: `Invalid arguments: ${e.message}`
                });
            }

            // Execute the tool via Apex
            const resultJson = await executeTool({
                toolId: toolDef.Id,
                parametersJson: JSON.stringify(parsedArgs)
            });

            // Parse the result
            const result = JSON.parse(resultJson);

            if (result.success) {
                return JSON.stringify(result.result);
            } else {
                return JSON.stringify({
                    error: result.error
                });
            }

        } catch (error) {
            console.error('Tool execution error:', error);
            return JSON.stringify({
                error: error.message || 'Unknown error'
            });
        }
    }

    /**
     * Continue conversation with tool results
     */
    async continueWithToolResults() {
        try {
            // Add empty assistant message for the next response
            this.addMessage('assistant', '', true);

            // Build conversation history including tool calls and results
            const history = this.buildConversationHistoryWithTools();

            // Stream next response from OCF_OpenRouter
            await this.streamOpenRouterResponse(history);

        } catch (error) {
            this.handleError('Error continuing conversation', error);
            this.removeLastMessageIfStreaming();
            this.isProcessing = false;
        }
    }

    /**
     * Build conversation history including tool calls and results
     */
    buildConversationHistoryWithTools() {
        const history = [];

        // Add all non-streaming messages
        for (const msg of this.messages) {
            // Skip streaming messages
            if (msg.streaming) {
                continue;
            }

            // Skip tool execution display messages (UI only, not LLM context)
            if (msg.isToolExecution) {
                continue;
            }

            // Include message if it has content OR tool_calls (assistant messages can have tool_calls without content)
            const hasContent = msg.content && msg.content.trim().length > 0;
            const hasToolCalls = msg.tool_calls && msg.tool_calls.length > 0;

            if (hasContent || hasToolCalls || msg.role === 'tool') {
                const historyMsg = {
                    role: msg.role,
                    content: msg.content || '' // Ensure content is at least empty string
                };

                // Add tool_calls if present (for assistant messages)
                if (msg.tool_calls && msg.tool_calls.length > 0) {
                    historyMsg.tool_calls = msg.tool_calls;
                }

                // Add tool metadata if present (for tool messages)
                if (msg.role === 'tool') {
                    if (msg.tool_call_id) {
                        historyMsg.tool_call_id = msg.tool_call_id;
                    }
                    if (msg.name) {
                        historyMsg.name = msg.name;
                    }
                }

                history.push(historyMsg);
            }
        }

        console.log('[HISTORY] Built conversation history:', JSON.stringify(history.map(m => ({
            role: m.role,
            hasContent: !!m.content,
            hasToolCalls: !!(m.tool_calls && m.tool_calls.length),
            tool_call_id: m.tool_call_id,
            name: m.name
        })), null, 2));
        return history;
    }

    /**
     * Send user message
     */
    async handleSendMessage() {
        const message = this.userInput.trim();

        if (!message || this.isProcessing) {
            return;
        }

        try {
            this.isProcessing = true;
            this.errorMessage = '';

            // Add user message to UI immediately
            this.addMessage('user', message);

            // Clear input
            this.userInput = '';

            // Explicitly clear the textarea element and reset its height
            const textarea = this.template.querySelector('.message-input');
            if (textarea) {
                textarea.value = '';
                textarea.style.height = 'auto';
            }

            // Add empty assistant message placeholder
            this.addMessage('assistant', '', true);

            // Build conversation history for API
            const history = this.buildConversationHistoryWithTools();

            // Stream response from OCF_OpenRouter
            await this.streamOpenRouterResponse(history);

        } catch (error) {
            this.handleError('Error sending message', error);
            this.removeLastMessageIfStreaming();
            this.isProcessing = false;
        }
    }

    /**
     * Stream response from OCF_OpenRouter API
     */
    async streamOpenRouterResponse(conversationHistory) {
        // Create abort controller for cancellation
        this.abortController = new AbortController();

        try {
            // Build request body
            const requestBody = {
                model: this.openRouterModel,
                messages: this.buildMessagesWithSystemPrompt(conversationHistory),
                stream: true,
                temperature: this.temperature,
                max_tokens: this.maxTokens
            };

            // Add tools if available
            const tools = this.formatToolsForOpenRouter();
            if (tools && tools.length > 0) {
                requestBody.tools = tools;
                requestBody.tool_choice = 'auto'; // Let the model decide when to use tools
            }

            console.log('[REQUEST] Sending to OCF_OpenRouter. Messages:', JSON.stringify(requestBody.messages, null, 2));
            const response = await fetch(this.apiEndpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.openRouterApiKey}`,
                    'HTTP-Referer': window.location.href,
                    'X-Title': 'Salesforce AI Agent'
                },
                body: JSON.stringify(requestBody),
                signal: this.abortController.signal
            });

            if (!response.ok) {
                // Try to get error details from response body
                let errorDetails = '';
                try {
                    const errorBody = await response.text();
                    errorDetails = errorBody;
                    console.error('OCF_OpenRouter error response:', errorBody);
                } catch (e) {
                    // Ignore parse errors
                }
                throw new Error(`API request failed: ${response.status} ${response.statusText}. Details: ${errorDetails}`);
            }

            // Process the streaming response
            await this.processStreamingResponse(response);

            // Mark as complete
            await this.handleStreamComplete();

        } catch (error) {
            if (error.name === 'AbortError') {
                console.log('Request was cancelled');
            } else {
                throw error;
            }
        }
    }

    /**
     * Process streaming response chunks
     */
    async processStreamingResponse(response) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let toolCallsBuffer = {}; // Buffer for accumulating tool calls
        let completeResponse = []; // Accumulate all chunks for logging

        try {
            while (true) {
                const { done, value } = await reader.read();

                if (done) {
                    break;
                }

                // Decode the chunk
                buffer += decoder.decode(value, { stream: true });

                // Process complete SSE messages (separated by double newlines)
                const lines = buffer.split('\n');
                buffer = lines.pop() || ''; // Keep incomplete line in buffer

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = line.substring(6).trim();

                        // Skip [DONE] message
                        if (data === '[DONE]') {
                            console.log('OCF_OpenRouter stream completed');
                            continue;
                        }

                        try {
                            const json = JSON.parse(data);
                            completeResponse.push(json); // Store for logging
                            const delta = json.choices?.[0]?.delta;

                            if (!delta) {
                                continue;
                            }

                            // Handle text content
                            if (delta.content) {
                                this.appendChunk(delta.content);
                            }

                            // Handle tool calls
                            if (delta.tool_calls) {
                                for (const toolCall of delta.tool_calls) {
                                    const index = toolCall.index;

                                    // Initialize tool call buffer if needed
                                    if (!toolCallsBuffer[index]) {
                                        toolCallsBuffer[index] = {
                                            id: toolCall.id || '',
                                            type: toolCall.type || 'function',
                                            function: {
                                                name: '',
                                                arguments: ''
                                            }
                                        };
                                    }

                                    // Accumulate tool call data
                                    if (toolCall.id) {
                                        toolCallsBuffer[index].id = toolCall.id;
                                    }
                                    if (toolCall.function?.name) {
                                        toolCallsBuffer[index].function.name += toolCall.function.name;
                                    }
                                    if (toolCall.function?.arguments) {
                                        toolCallsBuffer[index].function.arguments += toolCall.function.arguments;
                                    }
                                }
                            }
                        } catch (parseError) {
                            console.warn('Failed to parse SSE chunk:', data);
                        }
                    }
                }
            }

            // Convert tool calls buffer to array
            if (Object.keys(toolCallsBuffer).length > 0) {
                this.pendingToolCalls = Object.values(toolCallsBuffer);
                console.log('Tool calls accumulated:', this.pendingToolCalls);
            }

            // Log complete response
            console.log('Complete OCF_OpenRouter response:', JSON.stringify(completeResponse, null, 2));
            console.log('Total chunks received:', completeResponse.length);

        } finally {
            reader.releaseLock();
        }
    }

    /**
     * Append content chunk to current assistant message
     */
    appendChunk(chunk) {
        const lastMessage = this.messages[this.messages.length - 1];

        if (lastMessage && lastMessage.role === 'assistant') {
            // Create new array to trigger reactivity
            this.messages = this.messages.map((msg, index) => {
                if (index === this.messages.length - 1) {
                    return {
                        ...msg,
                        content: msg.content + chunk
                    };
                }
                return msg;
            });

            // Auto-scroll to bottom
            this.scrollToBottom();
        }
    }

    /**
     * Handle stream completion
     */
    async handleStreamComplete() {
        // Mark last message as not streaming
        const lastMessage = this.messages[this.messages.length - 1];
        if (lastMessage && lastMessage.role === 'assistant') {
            this.messages = this.messages.map((msg, index) => {
                if (index === this.messages.length - 1) {
                    return {
                        ...msg,
                        streaming: false,
                        tool_calls: this.pendingToolCalls.length > 0 ? this.pendingToolCalls : undefined
                    };
                }
                return msg;
            });
        }

        // Check if we need to execute tool calls
        if (this.pendingToolCalls.length > 0) {
            await this.executeToolCalls();
        } else {
            // No tool calls, clean up
            this.isProcessing = false;
            this.abortController = null;
        }
    }

    /**
     * Remove last message if it's streaming (used on error)
     */
    removeLastMessageIfStreaming() {
        if (this.messages.length > 0) {
            const lastMessage = this.messages[this.messages.length - 1];
            if (lastMessage.role === 'assistant' && lastMessage.streaming) {
                this.messages = this.messages.slice(0, -1);
            }
        }
    }

    /**
     * Cancel ongoing request
     */
    cancelRequest() {
        if (this.abortController) {
            this.abortController.abort();
            this.abortController = null;
            this.isProcessing = false;
            this.removeLastMessageIfStreaming();
        }
    }

    /**
     * Refresh/reset the conversation
     */
    handleRefreshConversation() {
        // Cancel any ongoing request first
        if (this.abortController) {
            this.abortController.abort();
            this.abortController = null;
        }

        // Reset all conversation state
        this.messages = [];
        this.userInput = '';
        this.errorMessage = '';
        this.isProcessing = false;

        // Show success toast
        this.dispatchEvent(
            new ShowToastEvent({
                title: 'Success',
                message: 'Conversation refreshed',
                variant: 'success'
            })
        );
    }

    /**
     * Add message to conversation
     */
    addMessage(role, content, streaming = false, metadata = null) {
        const message = {
            id: this.generateMessageId(),
            role: role,
            content: content,
            timestamp: new Date().toISOString(),
            streaming: streaming
        };

        // Add metadata for tool messages (tool_call_id, name)
        if (metadata) {
            Object.assign(message, metadata);
        }

        this.messages = [...this.messages, message];
        this.scrollToBottom();
    }

    /**
     * Build conversation history for API (exclude currently streaming message)
     */
    buildConversationHistory() {
        return this.messages
            .filter(msg => !msg.streaming && msg.content)
            .map(msg => ({
                role: msg.role,
                content: msg.content
            }));
    }

    /**
     * Build messages array with system prompt from agent custom instructions
     */
    buildMessagesWithSystemPrompt(conversationHistory) {
        const messages = [];

        // Add system message if custom instructions exist
        if (this.customInstructions) {
            messages.push({
                role: 'system',
                content: this.customInstructions
            });
        }

        // Add conversation history
        messages.push(...conversationHistory);

        return messages;
    }

    /**
     * Generate unique message ID
     */
    generateMessageId() {
        return 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }

    /**
     * Scroll chat to bottom
     */
    scrollToBottom() {
        setTimeout(() => {
            const container = this.template.querySelector('.messages-list');
            if (container) {
                container.scrollTop = container.scrollHeight;
            }
        }, 100);
    }

    /**
     * Handle errors
     */
    handleError(title, error) {
        console.error(title, error);

        const message = error.body?.message || error.message || 'Unknown error';
        this.errorMessage = message;

        this.dispatchEvent(
            new ShowToastEvent({
                title: title,
                message: message,
                variant: 'error'
            })
        );
    }
}
