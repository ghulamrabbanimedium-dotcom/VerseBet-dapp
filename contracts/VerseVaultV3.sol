// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/**
 * @title VerseVaultV3
 * @notice Custody vault with server-signed withdrawal vouchers
 * @dev Users deposit freely, withdraw with server-signed voucher
 * 
 * Flow:
 * 1. User deposits VERSE → tokens go to vault
 * 2. Server tracks off-chain balance (deposits credited, games debit/credit)
 * 3. User requests withdrawal → server signs voucher with amount/nonce
 * 4. User calls withdrawWithVoucher() with signature → tokens sent to user
 */
contract VerseVaultV3 {
    address public owner;
    address public signer; // Server's hot wallet that signs vouchers
    IERC20 public constant verseToken = IERC20(0xc708D6F2153933DAA50B2D0758955Be0A93A8FEc);
    
    // Withdrawal fee (in VERSE)
    uint256 public withdrawalFee = 5 * 10**18; // 5 VERSE
    uint256 public minWithdrawal = 10 * 10**18; // 10 VERSE
    
    // Used nonces per user (prevents replay)
    mapping(address => mapping(uint256 => bool)) public usedNonces;
    
    // Events
    event Deposited(address indexed user, uint256 amount);
    event WithdrawnWithVoucher(address indexed user, uint256 amount, uint256 fee, uint256 nonce);
    event SignerUpdated(address indexed oldSigner, address indexed newSigner);
    
    // EIP-712 domain separator
    bytes32 public DOMAIN_SEPARATOR;
    bytes32 public constant WITHDRAW_TYPEHASH = keccak256(
        "Withdraw(address user,uint256 amount,uint256 nonce,uint256 expiry)"
    );
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }
    
    constructor(address _signer) {
        owner = msg.sender;
        signer = _signer;
        
        DOMAIN_SEPARATOR = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256(bytes("VerseBetVault")),
                keccak256(bytes("3")),
                block.chainid,
                address(this)
            )
        );
    }
    
    /**
     * @notice Deposit VERSE tokens (user-initiated)
     * @dev User must approve vault first
     */
    function deposit(uint256 amount) external {
        require(amount > 0, "Amount must be > 0");
        require(verseToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        emit Deposited(msg.sender, amount);
    }
    
    /**
     * @notice Withdraw VERSE with server-signed voucher (user-initiated)
     * @param amount Amount to withdraw (before fee)
     * @param nonce Unique nonce for this withdrawal
     * @param expiry Timestamp when voucher expires
     * @param signature Server's EIP-712 signature
     */
    function withdrawWithVoucher(
        uint256 amount,
        uint256 nonce,
        uint256 expiry,
        bytes calldata signature
    ) external {
        require(amount >= minWithdrawal, "Below minimum");
        require(block.timestamp <= expiry, "Voucher expired");
        require(!usedNonces[msg.sender][nonce], "Nonce already used");
        
        // Verify signature
        bytes32 structHash = keccak256(
            abi.encode(WITHDRAW_TYPEHASH, msg.sender, amount, nonce, expiry)
        );
        bytes32 digest = keccak256(
            abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR, structHash)
        );
        
        address recovered = recoverSigner(digest, signature);
        require(recovered == signer, "Invalid signature");
        
        // Mark nonce as used
        usedNonces[msg.sender][nonce] = true;
        
        // Calculate net amount after fee
        uint256 netAmount = amount - withdrawalFee;
        require(netAmount > 0, "Amount too small after fee");
        require(verseToken.balanceOf(address(this)) >= netAmount, "Vault insufficient funds");
        
        // Transfer tokens to user
        require(verseToken.transfer(msg.sender, netAmount), "Transfer failed");
        
        emit WithdrawnWithVoucher(msg.sender, netAmount, withdrawalFee, nonce);
    }
    
    /**
     * @notice Get vault's total VERSE balance
     */
    function getVaultBalance() external view returns (uint256) {
        return verseToken.balanceOf(address(this));
    }
    
    // ============ SIGNATURE RECOVERY ============
    
    function recoverSigner(bytes32 digest, bytes memory signature) internal pure returns (address) {
        require(signature.length == 65, "Invalid signature length");
        
        bytes32 r;
        bytes32 s;
        uint8 v;
        
        assembly {
            r := mload(add(signature, 32))
            s := mload(add(signature, 64))
            v := byte(0, mload(add(signature, 96)))
        }
        
        if (v < 27) v += 27;
        require(v == 27 || v == 28, "Invalid v value");
        
        return ecrecover(digest, v, r, s);
    }
    
    // ============ OWNER FUNCTIONS ============
    
    function setSigner(address newSigner) external onlyOwner {
        emit SignerUpdated(signer, newSigner);
        signer = newSigner;
    }
    
    function setWithdrawalFee(uint256 newFee) external onlyOwner {
        withdrawalFee = newFee;
    }
    
    function setMinWithdrawal(uint256 newMin) external onlyOwner {
        minWithdrawal = newMin;
    }
    
    function emergencyWithdraw(address to, uint256 amount) external onlyOwner {
        require(verseToken.transfer(to, amount), "Transfer failed");
    }
    
    function transferOwnership(address newOwner) external onlyOwner {
        owner = newOwner;
    }
}
