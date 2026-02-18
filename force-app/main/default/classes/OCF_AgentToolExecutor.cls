/**
 * Executor for Agent Tools - handles executing Flow and Apex-based tools
 * Called from LWC when LLM requests tool execution
 */
public with sharing class OCF_AgentToolExecutor {

    /**
     * Execute a tool by ID with provided parameters
     * @param toolId The ID of the OCF_Agent_Tool__c record
     * @param parametersJson JSON string of parameters to pass to the tool
     * @return JSON string result from the tool execution
     */
    @AuraEnabled
    public static String executeTool(Id toolId, String parametersJson) {
        try {
            // Fetch the tool configuration
            OCF_Agent_Tool__c tool = getToolById(toolId);

            if (!tool.OCF_Is_Active__c) {
                throw new ToolExecutionException('Tool is not active');
            }

            // Parse parameters
            Map<String, Object> parameters = parseParameters(parametersJson);

            // Execute based on action type
            Object result;
            if (tool.OCF_Action_Type__c == 'Flow') {
                result = executeFlow(tool, parameters);
            } else if (tool.OCF_Action_Type__c == 'Apex') {
                result = executeApex(tool, parameters);
            } else {
                throw new ToolExecutionException('Unsupported action type: ' + tool.OCF_Action_Type__c);
            }

            // Return result as JSON
            return JSON.serialize(new ToolResult(true, result, null));

        } catch (Exception e) {
            return JSON.serialize(new ToolResult(false, null, e.getMessage()));
        }
    }

    /**
     * Get tool by ID
     */
    private static OCF_Agent_Tool__c getToolById(Id toolId) {
        List<OCF_Agent_Tool__c> tools = [
            SELECT Id, Name, OCF_Tool_Name__c, OCF_Description__c,
                   OCF_Action_Type__c, OCF_Action_Name__c,
                   OCF_Parameters_Schema__c, OCF_Return_Schema__c,
                   OCF_Is_Active__c, OCF_Requires_Confirmation__c, OCF_Timeout_Seconds__c
            FROM OCF_Agent_Tool__c
            WHERE Id = :toolId
            LIMIT 1
        ];

        if (tools.isEmpty()) {
            throw new ToolExecutionException('Tool not found: ' + toolId);
        }

        return tools[0];
    }

    /**
     * Parse parameters JSON string
     */
    private static Map<String, Object> parseParameters(String parametersJson) {
        if (String.isBlank(parametersJson)) {
            return new Map<String, Object>();
        }

        try {
            return (Map<String, Object>) JSON.deserializeUntyped(parametersJson);
        } catch (Exception e) {
            throw new ToolExecutionException('Invalid parameters JSON: ' + e.getMessage());
        }
    }

    /**
     * Execute a Flow-based tool
     */
    private static Object executeFlow(OCF_Agent_Tool__c tool, Map<String, Object> parameters) {
        String flowApiName = tool.OCF_Action_Name__c;

        if (String.isBlank(flowApiName)) {
            throw new ToolExecutionException('Flow API name is required');
        }

        // Build flow inputs
        Map<String, Object> flowInputs = new Map<String, Object>();

        // Add parameters as flow inputs
        if (parameters != null && !parameters.isEmpty()) {
            flowInputs.putAll(parameters);
        }

        try {
            // Execute the flow
            Flow.Interview flow = Flow.Interview.createInterview(flowApiName, flowInputs);
            flow.start();

            // Get output variables
            Map<String, Object> outputs = flow.getVariableValue('outputs') != null
                ? (Map<String, Object>) flow.getVariableValue('outputs')
                : new Map<String, Object>();

            // Try to get a specific output variable if defined in configuration
            Object result = flow.getVariableValue('result');
            if (result != null) {
                return result;
            }

            return outputs;

        } catch (Exception e) {
            throw new ToolExecutionException('Flow execution failed: ' + e.getMessage());
        }
    }

    /**
     * Execute an Apex-based tool
     * The Apex class must implement OCF_AgentToolCallable interface
     */
    private static Object executeApex(OCF_Agent_Tool__c tool, Map<String, Object> parameters) {
        String apexClassName = tool.OCF_Action_Name__c;

        if (String.isBlank(apexClassName)) {
            throw new ToolExecutionException('Apex class name is required');
        }

        try {
            // Get the type from the class name
            Type apexType = Type.forName(apexClassName);

            if (apexType == null) {
                throw new ToolExecutionException('Apex class not found: ' + apexClassName);
            }

            // Instantiate the class
            Object instance = apexType.newInstance();

            // Check if it implements the callable interface
            if (!(instance instanceof OCF_AgentToolCallable)) {
                throw new ToolExecutionException('Apex class must implement OCF_AgentToolCallable interface');
            }

            // Execute the tool
            OCF_AgentToolCallable callable = (OCF_AgentToolCallable) instance;
            return callable.execute(parameters);

        } catch (Exception e) {
            throw new ToolExecutionException('Apex execution failed: ' + e.getMessage());
        }
    }

    /**
     * Tool result wrapper class
     */
    public class ToolResult {
        @AuraEnabled public Boolean success;
        @AuraEnabled public Object result;
        @AuraEnabled public String error;

        public ToolResult(Boolean success, Object result, String error) {
            this.success = success;
            this.result = result;
            this.error = error;
        }
    }

    /**
     * Custom exception for tool execution errors
     */
    public class ToolExecutionException extends Exception {}
}
