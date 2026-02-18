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
                SELECT Id, Name, OCF_Description__c, OCF_OpenRouter_Model__c,
                       OCF_Temperature__c, OCF_Max_Tokens__c, OCF_Custom_Instructions__c,
                       OCF_Enable_Tools__c, OCF_Is_Active__c
                FROM OCF_Agent__c
                WHERE OCF_Is_Active__c = true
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
                SELECT Id, Name, OCF_Description__c, OCF_OpenRouter_Model__c,
                       OCF_Temperature__c, OCF_Max_Tokens__c, OCF_Top_P__c,
                       OCF_Frequency_Penalty__c, OCF_Presence_Penalty__c,
                       OCF_Custom_Instructions__c, OCF_Enable_Tools__c,
                       OCF_Max_Conversation_Turns__c, OCF_Is_Active__c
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
                SELECT Id, Name, OCF_Tool_Name__c, OCF_Description__c,
                       OCF_Action_Type__c, OCF_Action_Name__c,
                       OCF_Parameters_Schema__c, OCF_Return_Schema__c,
                       OCF_Is_Active__c, OCF_Requires_Confirmation__c, OCF_Timeout_Seconds__c
                FROM OCF_Agent_Tool__c
                WHERE OCF_Agent__c = :agentId
                AND OCF_Is_Active__c = true
                ORDER BY Name ASC
            ];
        } catch (Exception e) {
            throw new AuraHandledException('Error fetching agent tools: ' + e.getMessage());
        }
    }

    /**
     * Get the raw JSON schema stored in a specific field of an OCF_Agent_Tool__c record
     * @param toolId  The ID of the OCF_Agent_Tool__c record
     * @param fieldName  Either 'OCF_Parameters_Schema__c' or 'OCF_Return_Schema__c'
     * @return JSON string stored in the field, or null if empty
     */
    @AuraEnabled
    public static String getToolSchema(Id toolId, String fieldName) {
        try {
            if (fieldName == 'OCF_Parameters_Schema__c') {
                OCF_Agent_Tool__c tool = [
                    SELECT Id, OCF_Parameters_Schema__c
                    FROM OCF_Agent_Tool__c
                    WHERE Id = :toolId
                    LIMIT 1
                ];
                return tool.OCF_Parameters_Schema__c;
            } else if (fieldName == 'OCF_Return_Schema__c') {
                OCF_Agent_Tool__c tool = [
                    SELECT Id, OCF_Return_Schema__c
                    FROM OCF_Agent_Tool__c
                    WHERE Id = :toolId
                    LIMIT 1
                ];
                return tool.OCF_Return_Schema__c;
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
     * @param fieldName  Either 'OCF_Parameters_Schema__c' or 'OCF_Return_Schema__c'
     * @param schemaJson The JSON string to store
     */
    @AuraEnabled
    public static void saveToolSchema(Id toolId, String fieldName, String schemaJson) {
        try {
            OCF_Agent_Tool__c tool = new OCF_Agent_Tool__c(Id = toolId);
            if (fieldName == 'OCF_Parameters_Schema__c') {
                tool.OCF_Parameters_Schema__c = schemaJson;
            } else if (fieldName == 'OCF_Return_Schema__c') {
                tool.OCF_Return_Schema__c = schemaJson;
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
