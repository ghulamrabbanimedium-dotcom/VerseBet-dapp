// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title VerseVaultV2
 * @notice User-initiated withdrawal vault for VerseBet casino
 * @dev Users deposit VERSE, play games (balance tracked off-chain), and withdraw themselves
 */
contract VerseVaultV2 is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    
    IERC20 public immutable verseToken;
    
    // User balances (on-chain)
    mapping(address => uint256) public balances;
    
    // Withdrawal fee (in VERSE, covers gas reimbursement to operator)
    uint256 public withdrawalFee = 5 * 10**18; // 5 VERSE
    uint256 public minWithdrawal = 10 * 10**18; // 10 VERSE minimum
    
    // Events
    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount, uint256 fee);
    event BalanceAdjusted(address indexed user, int256 amount, string reason);
    event FeesCollected(address indexed to, uint256 amount);
    
    // Accumulated fees
    uint256 public accumulatedFees;
    
    constructor(address _verseToken) Ownable(msg.sender) {
        verseToken = IERC20(_verseToken);
    }
    
    /**
     * @notice Deposit VERSE tokens to your vault balance
     * @param amount Amount of VERSE to deposit
     */
    function deposit(uint256 amount) external nonReentrant {
        require(amount > 0, "Amount must be > 0");
        
        verseToken.safeTransferFrom(msg.sender, address(this), amount);
        balances[msg.sender] += amount;
        
        emit Deposited(msg.sender, amount);
    }
    
    /**
     * @notice Withdraw VERSE tokens from your vault balance
     * @param amount Amount of VERSE to withdraw (before fee)
     */
    function withdraw(uint256 amount) external nonReentrant {
        require(amount >= minWithdrawal, "Below minimum withdrawal");
        require(balances[msg.sender] >= amount, "Insufficient balance");
        
        uint256 netAmount = amount - withdrawalFee;
        require(netAmount > 0, "Amount too small after fee");
        
        balances[msg.sender] -= amount;
        accumulatedFees += withdrawalFee;
        
        verseToken.safeTransfer(msg.sender, netAmount);
        
        emit Withdrawn(msg.sender, netAmount, withdrawalFee);
    }
    
    /**
     * @notice Get user's vault balance
     */
    function getBalance(address user) external view returns (uint256) {
        return balances[user];
    }
    
    /**
     * @notice Get total vault balance (all deposits)
     */
    function getVaultBalance() external view returns (uint256) {
        return verseToken.balanceOf(address(this));
    }
    
    // ============ OWNER FUNCTIONS (for game results) ============
    
    /**
     * @notice Credit user balance (game winnings)
     * @dev Only owner can call - used by backend after game wins
     */
    function creditBalance(address user, uint256 amount, string calldata reason) external onlyOwner {
        balances[user] += amount;
        emit BalanceAdjusted(user, int256(amount), reason);
    }
    
    /**
     * @notice Debit user balance (game bets)
     * @dev Only owner can call - used by backend for placing bets
     */
    function debitBalance(address user, uint256 amount, string calldata reason) external onlyOwner {
        require(balances[user] >= amount, "Insufficient balance");
        balances[user] -= amount;
        emit BalanceAdjusted(user, -int256(amount), reason);
    }
    
    /**
     * @notice Collect accumulated fees
     */
    function collectFees(address to) external onlyOwner {
        uint256 fees = accumulatedFees;
        require(fees > 0, "No fees to collect");
        accumulatedFees = 0;
        verseToken.safeTransfer(to, fees);
        emit FeesCollected(to, fees);
    }
    
    /**
     * @notice Update withdrawal fee
     */
    function setWithdrawalFee(uint256 newFee) external onlyOwner {
        withdrawalFee = newFee;
    }
    
    /**
     * @notice Update minimum withdrawal
     */
    function setMinWithdrawal(uint256 newMin) external onlyOwner {
        minWithdrawal = newMin;
    }
    
    /**
     * @notice Emergency withdraw (owner only)
     */
    function emergencyWithdraw(address to, uint256 amount) external onlyOwner {
        verseToken.safeTransfer(to, amount);
    }
}
