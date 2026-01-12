// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
    function transfer(address recipient, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

contract VerseVault {
    IERC20 public verseToken = IERC20(0xc708D6F2153933DAA50B2D0758955Be0A93A8FEc);
    address public owner;
    
    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    
    constructor() {
        owner = msg.sender;
    }
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }
    
    function deposit(uint256 amount) external {
        require(amount > 0, "Amount must be > 0");
        require(verseToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        emit Deposited(msg.sender, amount);
    }
    
    function withdraw(address to, uint256 amount) external onlyOwner {
        require(amount > 0, "Amount must be > 0");
        require(verseToken.balanceOf(address(this)) >= amount, "Insufficient vault balance");
        require(verseToken.transfer(to, amount), "Transfer failed");
        emit Withdrawn(to, amount);
    }
    
    function getVaultBalance() external view returns (uint256) {
        return verseToken.balanceOf(address(this));
    }
    
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Invalid address");
        owner = newOwner;
    }
}
