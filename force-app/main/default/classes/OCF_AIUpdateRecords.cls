/**
 * Agent Tool: Update Salesforce Records
 * Allows the AI agent to update fields on existing records by explicit Id list.
 * Capped at 10 records per operation to prevent unintended mass updates.
 */
public with sharing class OCF_AIUpdateRecords implements OCF_AgentToolCallable {

    /**
     * Execute record update based on provided parameters
     * @param parameters Map containing: objectType, recordIds, fields
     * @return UpdateResult with per-record success/failure details
     */
    public Object execute(Map<String, Object> parameters) {
        try {
            // Validate required parameters
            if (!parameters.containsKey('objectType') || String.isBlank((String) parameters.get('objectType'))) {
                throw new UpdateException('Parameter "objectType" is required');
            }
            if (!parameters.containsKey('recordIds') || parameters.get('recordIds') == null) {
                throw new UpdateException('Parameter "recordIds" is required');
            }
            if (!parameters.containsKey('fields') || parameters.get('fields') == null) {
                throw new UpdateException('Parameter "fields" is required');
            }

            String objectType = (String) parameters.get('objectType');
            List<Object> idsObj = (List<Object>) parameters.get('recordIds');
            Map<String, Object> fieldsToUpdate = (Map<String, Object>) parameters.get('fields');

            if (idsObj.isEmpty()) {
                throw new UpdateException('At least one record ID is required');
            }
            if (fieldsToUpdate.isEmpty()) {
                throw new UpdateException('At least one field to update is required');
            }

            // Cap at 10 records per operation for safety
            Integer maxRecords = 10;
            if (idsObj.size() > maxRecords) {
                throw new UpdateException('Maximum ' + maxRecords + ' records can be updated per operation');
            }

            // Validate the SObject type exists
            Schema.SObjectType sObjType = Schema.getGlobalDescribe().get(objectType);
            if (sObjType == null) {
                throw new UpdateException('Unknown object type: ' + objectType);
            }

            // Build SObjects for update
            List<SObject> recordsToUpdate = new List<SObject>();
            for (Object idObj : idsObj) {
                String recordId = (String) idObj;
                SObject record = sObjType.newSObject(recordId);
                for (String fieldName : fieldsToUpdate.keySet()) {
                    record.put(fieldName, fieldsToUpdate.get(fieldName));
                }
                recordsToUpdate.add(record);
            }

            // Execute partial-success update
            Database.SaveResult[] saveResults = Database.update(recordsToUpdate, false);

            // Build per-record result list
            List<Map<String, Object>> resultDetails = new List<Map<String, Object>>();
            Integer successCount = 0;
            Integer failedCount = 0;

            for (Integer i = 0; i < saveResults.size(); i++) {
                Database.SaveResult sr = saveResults[i];
                Map<String, Object> detail = new Map<String, Object>();
                detail.put('id', (String) idsObj[i]);
                detail.put('success', sr.isSuccess());

                if (sr.isSuccess()) {
                    successCount++;
                } else {
                    failedCount++;
                    List<String> errors = new List<String>();
                    for (Database.Error err : sr.getErrors()) {
                        errors.add(err.getMessage());
                    }
                    detail.put('errors', errors);
                }

                resultDetails.add(detail);
            }

            return new UpdateResult(true, successCount, failedCount, resultDetails);

        } catch (UpdateException e) {
            throw e;
        } catch (Exception e) {
            throw new UpdateException('Update execution failed: ' + e.getMessage());
        }
    }

    /**
     * Result wrapper class
     */
    public class UpdateResult {
        public Boolean success;
        public Integer updatedCount;
        public Integer failedCount;
        public List<Map<String, Object>> results;

        public UpdateResult(Boolean success, Integer updatedCount, Integer failedCount, List<Map<String, Object>> results) {
            this.success = success;
            this.updatedCount = updatedCount;
            this.failedCount = failedCount;
            this.results = results;
        }
    }

    /**
     * Custom exception for update errors
     */
    public class UpdateException extends Exception {}
}
