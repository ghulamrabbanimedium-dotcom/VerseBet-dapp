// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
    function transfer(address recipient, uint256 amount) external returns (bool);
}

contract VerseDiceV2 {
    IERC20 public verseToken = IERC20(0xc708D6F2153933DAA50B2D0758955Be0A93A8FEc);
    
    uint256 public constant MIN_BET = 1 * 10**18;        // 1 VERSE
    uint256 public constant MAX_BET = 1000000 * 10**18;  // 1,000,000 VERSE
    
    event DiceRolled(address indexed player, uint256 amount, bool rollUnder, uint256 result, bool won, uint256 payout);
    
    function rollDice(uint256 amount, bool rollUnder) external {
        require(amount >= MIN_BET && amount <= MAX_BET, "Bet must be 1-1,000,000 VERSE");
        require(verseToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        
        uint256 result = (uint256(keccak256(abi.encodePacked(block.timestamp, msg.sender, block.prevrandao))) % 100) + 1;
        
        bool won = (rollUnder && result < 50) || (!rollUnder && result >= 50);
        uint256 payout = 0;
        
        if (won) {
            payout = (amount * 195) / 100;  // 1.95x payout
            verseToken.transfer(msg.sender, payout);
        }
        
        emit DiceRolled(msg.sender, amount, rollUnder, result, won, payout);
    }
}
