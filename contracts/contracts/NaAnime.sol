// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/*
 * NaAnime - generative anime NFTs for the Flare networks.
 *
 * Self-contained ERC-721 with the pieces a marketplace actually needs to list
 * and verify a collection:
 *
 *   ERC-721 + ERC-721Metadata   name/symbol/tokenURI
 *   ERC-2981                    on-chain royalty terms
 *   contractURI()               collection-level metadata
 *   provenanceHash              immutable commitment to the art, set at deploy
 *   freezeMetadata()            one-way switch that makes the baseURI permanent
 *
 * Token ids are sequential from 1. There is no burn, so totalSupply is simply
 * the number minted.
 */

interface IERC165 {
    function supportsInterface(bytes4 interfaceId) external view returns (bool);
}

interface IERC721 is IERC165 {
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);

    function balanceOf(address owner) external view returns (uint256);
    function ownerOf(uint256 tokenId) external view returns (address);
    function safeTransferFrom(address from, address to, uint256 tokenId, bytes calldata data) external;
    function safeTransferFrom(address from, address to, uint256 tokenId) external;
    function transferFrom(address from, address to, uint256 tokenId) external;
    function approve(address to, uint256 tokenId) external;
    function setApprovalForAll(address operator, bool approved) external;
    function getApproved(uint256 tokenId) external view returns (address);
    function isApprovedForAll(address owner, address operator) external view returns (bool);
}

interface IERC721Metadata is IERC721 {
    function name() external view returns (string memory);
    function symbol() external view returns (string memory);
    function tokenURI(uint256 tokenId) external view returns (string memory);
}

interface IERC721Receiver {
    function onERC721Received(address operator, address from, uint256 tokenId, bytes calldata data)
        external returns (bytes4);
}

interface IERC2981 is IERC165 {
    function royaltyInfo(uint256 tokenId, uint256 salePrice)
        external view returns (address receiver, uint256 royaltyAmount);
}

contract NaAnime is IERC721Metadata, IERC2981 {
    // ------------------------------------------------------------ metadata

    string private _name;
    string private _symbol;
    string private _baseTokenURI;
    string private _uriSuffix;
    string private _contractURI;

    /// sha256 over the concatenated per-token image hashes, in token order.
    /// Set once at deploy and never writable again - this is the art commitment.
    bytes32 public immutable provenanceHash;

    /// Once true, the baseURI and suffix can never change again.
    bool public metadataFrozen;

    // -------------------------------------------------------------- supply

    uint256 public immutable maxSupply;
    uint256 private _nextTokenId = 1;

    // --------------------------------------------------------------- sale

    /// Public mint is off until the owner turns it on; airdrops work regardless.
    bool public saleActive;
    uint256 public mintPrice;
    uint256 public maxPerWallet;
    mapping(address => uint256) public mintedBy;

    // ------------------------------------------------------------ ERC-721

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;

    // ------------------------------------------------------------ royalty

    address public royaltyReceiver;
    uint96 public royaltyBps; // out of 10_000

    // ---------------------------------------------------------- ownership

    address public owner;

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event BaseURIUpdated(string baseURI, string suffix);
    event ContractURIUpdated(string contractURI);
    event MetadataFrozen();
    event RoyaltyUpdated(address receiver, uint96 bps);
    event SaleStateUpdated(bool active, uint256 price, uint256 maxPerWallet);
    event Withdrawn(address indexed to, uint256 amount);

    error NotOwner();
    error ZeroAddress();
    error NonexistentToken();
    error NotAuthorized();
    error WrongFrom();
    error UnsafeRecipient();
    error SupplyExceeded();
    error MetadataIsFrozen();
    error SaleInactive();
    error WrongPayment();
    error WalletLimit();
    error RoyaltyTooHigh();
    error NothingToWithdraw();
    error WithdrawFailed();
    error LengthMismatch();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(
        string memory name_,
        string memory symbol_,
        string memory baseTokenURI_,
        string memory uriSuffix_,
        string memory contractURI_,
        uint256 maxSupply_,
        address royaltyReceiver_,
        uint96 royaltyBps_,
        bytes32 provenanceHash_
    ) {
        if (royaltyReceiver_ == address(0)) revert ZeroAddress();
        if (royaltyBps_ > 1000) revert RoyaltyTooHigh(); // hard cap at 10%

        _name = name_;
        _symbol = symbol_;
        _baseTokenURI = baseTokenURI_;
        _uriSuffix = uriSuffix_;
        _contractURI = contractURI_;
        maxSupply = maxSupply_;
        royaltyReceiver = royaltyReceiver_;
        royaltyBps = royaltyBps_;
        provenanceHash = provenanceHash_;

        owner = msg.sender;
        emit OwnershipTransferred(address(0), msg.sender);
    }

    // ------------------------------------------------------------ metadata

    function name() external view returns (string memory) { return _name; }
    function symbol() external view returns (string memory) { return _symbol; }
    function baseTokenURI() external view returns (string memory) { return _baseTokenURI; }
    function contractURI() external view returns (string memory) { return _contractURI; }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        if (_owners[tokenId] == address(0)) revert NonexistentToken();
        return string.concat(_baseTokenURI, _toString(tokenId), _uriSuffix);
    }

    /**
     * Point the collection at its pinned metadata directory.
     * Kept mutable so the CID can be set after the art is uploaded, then locked
     * forever with freezeMetadata().
     */
    function setBaseURI(string calldata baseURI_, string calldata suffix_) external onlyOwner {
        if (metadataFrozen) revert MetadataIsFrozen();
        _baseTokenURI = baseURI_;
        _uriSuffix = suffix_;
        emit BaseURIUpdated(baseURI_, suffix_);
    }

    function setContractURI(string calldata contractURI_) external onlyOwner {
        if (metadataFrozen) revert MetadataIsFrozen();
        _contractURI = contractURI_;
        emit ContractURIUpdated(contractURI_);
    }

    /// One-way. After this the token URIs are permanent.
    function freezeMetadata() external onlyOwner {
        metadataFrozen = true;
        emit MetadataFrozen();
    }

    // -------------------------------------------------------------- supply

    function totalSupply() public view returns (uint256) { return _nextTokenId - 1; }
    function nextTokenId() external view returns (uint256) { return _nextTokenId; }

    // -------------------------------------------------------------- minting

    /// Owner mint: `quantity` sequential tokens to `to`.
    function airdrop(address to, uint256 quantity) external onlyOwner {
        _mintMany(to, quantity);
    }

    /// Owner mint: one token each to every address in `recipients`.
    function airdropEach(address[] calldata recipients) external onlyOwner {
        uint256 len = recipients.length;
        if (_nextTokenId + len - 1 > maxSupply + 1) revert SupplyExceeded();
        for (uint256 i = 0; i < len; ++i) {
            _mintMany(recipients[i], 1);
        }
    }

    /// Owner mint: `amounts[i]` tokens to `recipients[i]`.
    function airdropBatch(address[] calldata recipients, uint256[] calldata amounts) external onlyOwner {
        if (recipients.length != amounts.length) revert LengthMismatch();
        for (uint256 i = 0; i < recipients.length; ++i) {
            _mintMany(recipients[i], amounts[i]);
        }
    }

    function mint(uint256 quantity) external payable {
        if (!saleActive) revert SaleInactive();
        if (msg.value != mintPrice * quantity) revert WrongPayment();
        if (maxPerWallet != 0 && mintedBy[msg.sender] + quantity > maxPerWallet) revert WalletLimit();
        mintedBy[msg.sender] += quantity;
        _mintMany(msg.sender, quantity);
    }

    function _mintMany(address to, uint256 quantity) private {
        if (to == address(0)) revert ZeroAddress();
        uint256 start = _nextTokenId;
        if (start + quantity - 1 > maxSupply) revert SupplyExceeded();

        // Balance is bumped once rather than per token.
        unchecked {
            _balances[to] += quantity;
            _nextTokenId = start + quantity;
        }

        for (uint256 i = 0; i < quantity; ++i) {
            uint256 tokenId = start + i;
            _owners[tokenId] = to;
            emit Transfer(address(0), to, tokenId);
            if (to.code.length != 0) _checkReceiver(address(0), to, tokenId, '');
        }
    }

    // ---------------------------------------------------------------- sale

    function setSale(bool active, uint256 price, uint256 perWallet) external onlyOwner {
        saleActive = active;
        mintPrice = price;
        maxPerWallet = perWallet;
        emit SaleStateUpdated(active, price, perWallet);
    }

    function withdraw(address payable to) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        uint256 amount = address(this).balance;
        if (amount == 0) revert NothingToWithdraw();
        (bool ok, ) = to.call{value: amount}('');
        if (!ok) revert WithdrawFailed();
        emit Withdrawn(to, amount);
    }

    // ------------------------------------------------------------- ERC-721

    function balanceOf(address owner_) external view returns (uint256) {
        if (owner_ == address(0)) revert ZeroAddress();
        return _balances[owner_];
    }

    function ownerOf(uint256 tokenId) public view returns (address) {
        address o = _owners[tokenId];
        if (o == address(0)) revert NonexistentToken();
        return o;
    }

    function approve(address to, uint256 tokenId) external {
        address o = ownerOf(tokenId);
        if (msg.sender != o && !_operatorApprovals[o][msg.sender]) revert NotAuthorized();
        _tokenApprovals[tokenId] = to;
        emit Approval(o, to, tokenId);
    }

    function getApproved(uint256 tokenId) external view returns (address) {
        if (_owners[tokenId] == address(0)) revert NonexistentToken();
        return _tokenApprovals[tokenId];
    }

    function setApprovalForAll(address operator, bool approved) external {
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function isApprovedForAll(address owner_, address operator) external view returns (bool) {
        return _operatorApprovals[owner_][operator];
    }

    function transferFrom(address from, address to, uint256 tokenId) public {
        if (to == address(0)) revert ZeroAddress();
        address o = _owners[tokenId];
        if (o == address(0)) revert NonexistentToken();
        if (o != from) revert WrongFrom();
        if (
            msg.sender != o &&
            msg.sender != _tokenApprovals[tokenId] &&
            !_operatorApprovals[o][msg.sender]
        ) revert NotAuthorized();

        delete _tokenApprovals[tokenId];
        unchecked {
            _balances[from] -= 1;
            _balances[to] += 1;
        }
        _owners[tokenId] = to;
        emit Transfer(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId) external {
        safeTransferFrom(from, to, tokenId, '');
    }

    function safeTransferFrom(address from, address to, uint256 tokenId, bytes memory data) public {
        transferFrom(from, to, tokenId);
        if (to.code.length != 0) _checkReceiver(from, to, tokenId, data);
    }

    function _checkReceiver(address from, address to, uint256 tokenId, bytes memory data) private {
        try IERC721Receiver(to).onERC721Received(msg.sender, from, tokenId, data) returns (bytes4 retval) {
            if (retval != IERC721Receiver.onERC721Received.selector) revert UnsafeRecipient();
        } catch {
            revert UnsafeRecipient();
        }
    }

    // ------------------------------------------------------------- ERC-2981

    function setRoyalty(address receiver, uint96 bps) external onlyOwner {
        if (receiver == address(0)) revert ZeroAddress();
        if (bps > 1000) revert RoyaltyTooHigh();
        royaltyReceiver = receiver;
        royaltyBps = bps;
        emit RoyaltyUpdated(receiver, bps);
    }

    function royaltyInfo(uint256, uint256 salePrice)
        external view returns (address receiver, uint256 royaltyAmount)
    {
        return (royaltyReceiver, (salePrice * royaltyBps) / 10_000);
    }

    // -------------------------------------------------------------- ERC-165

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return
            interfaceId == 0x01ffc9a7 || // ERC-165
            interfaceId == 0x80ac58cd || // ERC-721
            interfaceId == 0x5b5e139f || // ERC-721Metadata
            interfaceId == 0x2a55205a;   // ERC-2981
    }

    // ------------------------------------------------------------ ownership

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    // ---------------------------------------------------------------- utils

    function _toString(uint256 value) private pure returns (string memory) {
        if (value == 0) return '0';
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) { digits++; temp /= 10; }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
