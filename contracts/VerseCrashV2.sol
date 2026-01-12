// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
    function transfer(address recipient, uint256 amount) external returns (bool);
}

contract VerseCrashV2 {
    IERC20 public verseToken = IERC20(0xc708D6F2153933DAA50B2D0758955Be0A93A8FEc);
    
    uint256 public constant MIN_BET = 1 * 10**18;        // 1 VERSE
    uint256 public constant MAX_BET = 1000000 * 10**18;  // 1,000,000 VERSE
    
    event CrashPlayed(address indexed player, uint256 amount, uint256 targetMultiplier, uint256 crashPoint, bool won, uint256 payout);
    
    function playCrash(uint256 amount, uint256 targetMultiplier) external {
        require(amount >= MIN_BET && amount <= MAX_BET, "Bet must be 1-1,000,000 VERSE");
        require(targetMultiplier >= 100, "Min multiplier 100 (1x)");
        require(verseToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        
        // Randomly generate crash point between 100 and 1000 (1x to 10x)
        uint256 crashPoint = (uint256(keccak256(abi.encodePacked(block.timestamp, msg.sender, block.prevrandao))) % 900) + 100;
        
        bool won = targetMultiplier <= crashPoint;
        uint256 payout = 0;
        
        if (won) {
            payout = (amount * targetMultiplier) / 100;
            verseToken.transfer(msg.sender, payout);
        }
        
        emit CrashPlayed(msg.sender, amount, targetMultiplier, crashPoint, won, payout);
    }
}
