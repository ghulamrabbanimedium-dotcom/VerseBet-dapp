// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
    function transfer(address recipient, uint256 amount) external returns (bool);
}

interface AggregatorV3Interface {
    function latestRoundData() external view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

contract VersePriceBetV2 {
    IERC20 public verseToken = IERC20(0xc708D6F2153933DAA50B2D0758955Be0A93A8FEc);
    AggregatorV3Interface internal btcPriceFeed = AggregatorV3Interface(0xc907E11341aD22f9210EBE4e016256EcD9D5C758);
    
    uint256 public constant MIN_BET = 1 * 10**18;        // 1 VERSE
    uint256 public constant MAX_BET = 1000000 * 10**18;  // 1,000,000 VERSE
    
    struct Bet {
        address player;
        bool isUp;
        uint256 entryPrice;
        uint256 timestamp;
        uint256 amount;
        bool resolved;
    }
    
    mapping(address => Bet) public activeBets;
    
    event BetPlaced(address indexed player, uint256 amount, bool isUp, uint256 entryPrice);
    event BetResolved(address indexed player, bool won, uint256 payout);
    
    function getLatestPrice() public view returns (uint256) {
        (, int256 answer, , , ) = btcPriceFeed.latestRoundData();
        return uint256(answer);
    }
    
    function placeBet(uint256 amount, bool _predictUp) external {
        require(amount >= MIN_BET && amount <= MAX_BET, "Bet must be 1-1,000,000 VERSE");
        require(verseToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        
        activeBets[msg.sender] = Bet({
            player: msg.sender,
            isUp: _predictUp,
            entryPrice: getLatestPrice(),
            timestamp: block.timestamp,
            amount: amount,
            resolved: false
        });
        
        emit BetPlaced(msg.sender, amount, _predictUp, getLatestPrice());
    }
    
    function claimReward() external {
        Bet storage bet = activeBets[msg.sender];
        require(!bet.resolved, "Already resolved");
        require(block.timestamp >= bet.timestamp + 5 minutes, "Wait 5 minutes");
        
        uint256 currentPrice = getLatestPrice();
        bool won = (bet.isUp && currentPrice > bet.entryPrice) || (!bet.isUp && currentPrice < bet.entryPrice);
        
        bet.resolved = true;
        uint256 payout = 0;
        
        if (won) {
            payout = (bet.amount * 190) / 100;  // 1.9x payout
            verseToken.transfer(msg.sender, payout);
        }
        
        emit BetResolved(msg.sender, won, payout);
    }
}
