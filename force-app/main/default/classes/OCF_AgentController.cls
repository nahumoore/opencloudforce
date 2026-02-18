/**
 * Controller for managing OCF_Agent__c records
 * Provides methods for fetching active agents for the agent hub
 */
public with sharing class OCF_AgentController {

    /**
     * Get all active agents for display in the hub
     * @return List of active agents with relevant fields
     */
    @AuraEnabled(cacheable=true)
    public static List<OCF_Agent__c> getActiveAgents() {
        try {
            return [
                SELECT Id, Name, Description__c, OpenRouter_Model__c,
                       Temperature__c, Max_Tokens__c, Custom_Instructions__c,
                       Enable_Tools__c, Is_Active__c
                FROM OCF_Agent__c
                WHERE Is_Active__c = true
                ORDER BY Name ASC
                LIMIT 100
            ];
        } catch (Exception e) {
            throw new AuraHandledException('Error fetching agents: ' + e.getMessage());
        }
    }

    /**
     * Get a specific agent by ID
     * @param agentId The ID of the agent to fetch
     * @return OCF_Agent__c record with full details
     */
    @AuraEnabled(cacheable=true)
    public static OCF_Agent__c getAgentById(Id agentId) {
        try {
            return [
                SELECT Id, Name, Description__c, OpenRouter_Model__c,
                       Temperature__c, Max_Tokens__c, Top_P__c,
                       Frequency_Penalty__c, Presence_Penalty__c,
                       Custom_Instructions__c, Enable_Tools__c,
                       Max_Conversation_Turns__c, Is_Active__c
                FROM OCF_Agent__c
                WHERE Id = :agentId
                LIMIT 1
            ];
        } catch (Exception e) {
            throw new AuraHandledException('Error fetching agent: ' + e.getMessage());
        }
    }

    /**
     * Get active tools for a specific agent
     * @param agentId The ID of the agent
     * @return List of active OCF_Agent_Tool__c records
     */
    @AuraEnabled(cacheable=true)
    public static List<OCF_Agent_Tool__c> getAgentTools(Id agentId) {
        try {
            return [
                SELECT Id, Name, Tool_Name__c, Description__c,
                       Action_Type__c, Action_Name__c,
                       Parameters_Schema__c, Return_Schema__c,
                       Is_Active__c, Requires_Confirmation__c, Timeout_Seconds__c
                FROM OCF_Agent_Tool__c
                WHERE OCF_Agent__c = :agentId
                AND Is_Active__c = true
                ORDER BY Name ASC
            ];
        } catch (Exception e) {
            throw new AuraHandledException('Error fetching agent tools: ' + e.getMessage());
        }
    }

    /**
     * Get the raw JSON schema stored in a specific field of an OCF_Agent_Tool__c record
     * @param toolId  The ID of the OCF_Agent_Tool__c record
     * @param fieldName  Either 'Parameters_Schema__c' or 'Return_Schema__c'
     * @return JSON string stored in the field, or null if empty
     */
    @AuraEnabled
    public static String getToolSchema(Id toolId, String fieldName) {
        try {
            if (fieldName == 'Parameters_Schema__c') {
                OCF_Agent_Tool__c tool = [
                    SELECT Id, Parameters_Schema__c
                    FROM OCF_Agent_Tool__c
                    WHERE Id = :toolId
                    LIMIT 1
                ];
                return tool.Parameters_Schema__c;
            } else if (fieldName == 'Return_Schema__c') {
                OCF_Agent_Tool__c tool = [
                    SELECT Id, Return_Schema__c
                    FROM OCF_Agent_Tool__c
                    WHERE Id = :toolId
                    LIMIT 1
                ];
                return tool.Return_Schema__c;
            }
            throw new AuraHandledException('Invalid field name: ' + fieldName);
        } catch (AuraHandledException e) {
            throw e;
        } catch (Exception e) {
            throw new AuraHandledException('Error fetching schema: ' + e.getMessage());
        }
    }

    /**
     * Save a JSON schema to a specific field of an OCF_Agent_Tool__c record
     * @param toolId     The ID of the OCF_Agent_Tool__c record
     * @param fieldName  Either 'Parameters_Schema__c' or 'Return_Schema__c'
     * @param schemaJson The JSON string to store
     */
    @AuraEnabled
    public static void saveToolSchema(Id toolId, String fieldName, String schemaJson) {
        try {
            OCF_Agent_Tool__c tool = new OCF_Agent_Tool__c(Id = toolId);
            if (fieldName == 'Parameters_Schema__c') {
                tool.Parameters_Schema__c = schemaJson;
            } else if (fieldName == 'Return_Schema__c') {
                tool.Return_Schema__c = schemaJson;
            } else {
                throw new AuraHandledException('Invalid field name: ' + fieldName);
            }
            update tool;
        } catch (AuraHandledException e) {
            throw e;
        } catch (Exception e) {
            throw new AuraHandledException('Error saving schema: ' + e.getMessage());
        }
    }
}
