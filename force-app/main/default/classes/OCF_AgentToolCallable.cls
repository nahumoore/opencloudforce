/**
 * Interface that Apex-based agent tools must implement
 * Provides a standard way to execute custom logic from agent tools
 */
public interface OCF_AgentToolCallable {
    /**
     * Execute the tool with provided parameters
     * @param parameters Map of parameter name to value
     * @return Object result that will be serialized to JSON and sent back to the LLM
     */
    Object execute(Map<String, Object> parameters);
}
