// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
    function transfer(address recipient, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

contract VersePotDrawV2 {
    IERC20 public verseToken = IERC20(0xc708D6F2153933DAA50B2D0758955Be0A93A8FEc);
    
    address public owner;
    uint256 public constant MIN_BET = 1 * 10**18;        // 1 VERSE
    uint256 public constant MAX_BET = 1000000 * 10**18;  // 1,000,000 VERSE
    uint256 public constant ROUND_DURATION = 30 minutes;
    
    struct Entry {
        address player;
        uint256 amount;
    }
    
    Entry[] public entries;
    uint256 public totalPot;
    uint256 public nextDrawTime;
    
    event TicketBought(address indexed player, uint256 amount);
    event WinnerPicked(address indexed winner, uint256 amount);
    
    constructor() {
        owner = msg.sender;
        nextDrawTime = block.timestamp + ROUND_DURATION;
    }
    
    function enterDraw(uint256 amount) external {
        require(block.timestamp < nextDrawTime, "Round ended");
        require(amount >= MIN_BET && amount <= MAX_BET, "Bet must be 1-1,000,000 VERSE");
        require(verseToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        
        entries.push(Entry(msg.sender, amount));
        totalPot += amount;
        
        emit TicketBought(msg.sender, amount);
    }
    
    function pickWinner() external {
        require(block.timestamp >= nextDrawTime, "Round not ended");
        require(entries.length > 0, "No players");
        
        // Weighted random selection based on bet amounts
        uint256 randomValue = uint256(keccak256(abi.encodePacked(block.timestamp, entries.length))) % totalPot;
        uint256 cumulative = 0;
        address winner;
        
        for (uint i = 0; i < entries.length; i++) {
            cumulative += entries[i].amount;
            if (randomValue < cumulative) {
                winner = entries[i].player;
                break;
            }
        }
        
        uint256 prize = verseToken.balanceOf(address(this));
        verseToken.transfer(winner, prize);
        
        emit WinnerPicked(winner, prize);
        
        // Reset for next round
        delete entries;
        totalPot = 0;
        nextDrawTime = block.timestamp + ROUND_DURATION;
    }
    
    function getPlayerCount() external view returns (uint256) {
        return entries.length;
    }
}
