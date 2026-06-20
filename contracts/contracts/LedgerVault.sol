// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract LedgerVault {
    address public operator;
    uint256 public totalUpdates;

    mapping(address => string) private latestRecord;
    mapping(address => uint256) public updateCount;

    event RecordCommitted(address indexed user, string rootHash, uint256 index);

    constructor() {
        operator = msg.sender;
    }

    function commit(string calldata rootHash) external {
        _commit(msg.sender, rootHash);
    }

    function commitFor(address user, string calldata rootHash) external {
        require(msg.sender == operator, "not operator");
        _commit(user, rootHash);
    }

    function _commit(address user, string calldata rootHash) internal {
        latestRecord[user] = rootHash;
        uint256 idx = updateCount[user]++;
        totalUpdates++;
        emit RecordCommitted(user, rootHash, idx);
    }

    function getRecord(address user) external view returns (string memory) {
        return latestRecord[user];
    }
}
