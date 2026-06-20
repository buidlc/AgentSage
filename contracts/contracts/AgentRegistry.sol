// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract AgentRegistry {
    address public operator;
    uint256 public agentCount;
    uint256 public actionCount;

    struct Agent {
        address owner;
        string name;
        uint256 actions;
        bool active;
        bool exists;
    }

    mapping(uint256 => Agent) public agents;

    event AgentCreated(uint256 indexed agentId, address indexed owner, string name);
    event ActionLogged(uint256 indexed agentId, uint256 actionIndex, string outputHash);
    event AgentStatusChanged(uint256 indexed agentId, bool active);

    constructor() {
        operator = msg.sender;
    }

    modifier onlyOperator() {
        require(msg.sender == operator, "not operator");
        _;
    }

    function createAgent(string calldata name) external returns (uint256 id) {
        id = ++agentCount;
        agents[id] = Agent(msg.sender, name, 0, true, true);
        emit AgentCreated(id, msg.sender, name);
    }

    function logAction(uint256 agentId, string calldata outputHash) external onlyOperator {
        Agent storage a = agents[agentId];
        require(a.exists, "no agent");
        uint256 idx = a.actions++;
        actionCount++;
        emit ActionLogged(agentId, idx, outputHash);
    }

    function setActive(uint256 agentId, bool active) external onlyOperator {
        Agent storage a = agents[agentId];
        require(a.exists, "no agent");
        a.active = active;
        emit AgentStatusChanged(agentId, active);
    }
}
