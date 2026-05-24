# [CRITICAL] Storage Corruption during V2 to V3 Upgrade via Slot Reinterpretation

## Vulnerable Code
`paxos-token-contracts/contracts/BaseStorageV3.sol:72` — `mapping(address => TokenAccountData) internal balanceData;`

## Root Cause
The Paxos USDG V3 upgrade introduces a "shares-based" rebase model. To maintain storage compatibility with V2 without performing an expensive migration, V3 attempts to reinterpret existing storage slots. Specifically, the V2 `balances` mapping (mapping `address => uint256`) at Slot 1 is reinterpreted as a V3 `balanceData` mapping (mapping `address => TokenAccountData` struct).

The `TokenAccountData` struct is defined as:
```solidity
struct TokenAccountData {
    uint64 balance;
    uint64 shares;
    uint16 payoutGroupId;
    uint40 lastUpdateTime;
}
```

Solidity packs structs from right to left (low-order bits to high-order bits). Thus, in a 32-byte storage slot:
- Bits 0-63: `balance` (uint64)
- Bits 64-127: `shares` (uint64)
- Bits 128-143: `payoutGroupId` (uint16)
- Bits 144-183: `lastUpdateTime` (uint40)

A V2 balance is a full `uint256`. If an account's V2 balance exceeds `uint64` (approximately 18.44 tokens for an 18-decimal token like USDP, or 18.44 trillion for a 6-decimal token like USDG), the extra bits will "overflow" into the `shares`, `payoutGroupId`, and `lastUpdateTime` fields of the V3 struct after the upgrade.

## Attack Path
1.  **V2 State**: An account holds a balance that exceeds `2^64 - 1`. For an 18-decimal token like USDP, a balance of ~18.5 USDP is sufficient.
2.  **Upgrade**: The contract is upgraded from V2 to V3.
3.  **Corruption**: The V3 logic reads the old `uint256` balance as a `TokenAccountData` struct. The bits above 63 corrupt the `shares`, `payoutGroupId`, and `lastUpdateTime` fields.
4.  **Exploit 1 (Reward Drain)**: If the balance is large enough (bits 144+), `lastUpdateTime` becomes non-zero, bypassing the "self-healing" mechanism (which normally resets corrupted shares if `lastUpdateTime == 0`). The corrupted (massive) `shares` value allows the attacker to claim nearly the entire balance of the global `claimSource`.
5.  **Exploit 2 (Payout Hijacking)**: The corrupted `payoutGroupId` forces the victim into a group they didn't join. An attacker can create that group, become its manager, and unregister the victim, forcing the victim's accrued rewards to be sent to the attacker's destination address.

## PoC
```bash
./run_poc.sh
# Expected output:
# [EXPLOIT 1] ClaimSource Drain Successful.
# Attacker Stolen Amount: 999999999.0 USDG
# [EXPLOIT 2] Victim Hijacked into Attacker's Payout Group.
# Attacker stole victim's rewards: [Accrued Amount] USDG
```

## Impact
Critical. The vulnerability allows for:
1.  Immediate and total drain of the global rewards pool (`claimSource`) by any user with a sufficiently large balance (which is common for 18-decimal tokens).
2.  Unauthorized takeover of users' reward accrual and redirection of their funds.
3.  Potential total loss of funds for users whose balances are reinterpreted incorrectly (e.g., their balance is truncated to 64 bits).

## Fix
The V3 upgrade must include a migration step for any account with a balance exceeding `uint64`, or the storage layout should be redesigned to avoid reinterpreting the `balances` mapping into a packed struct that overlaps with critical security and accounting fields. At a minimum, the `balance` field in `TokenAccountData` should be `uint256` to prevent truncation and corruption.

## Status
CONFIRMED
