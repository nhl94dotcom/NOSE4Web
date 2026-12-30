; NOSE4Web's User Records for every team, for NHL 94 Genesis. The source of TEAM_RECORDS_CODE in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- teamrecords68k.asm,teamrecords68k.bin
; The game's save memory has the player records of 28 teams (26 of 4 bytes each) at 0-$B5F, their crowd records (16
; bytes each) at $B60-$D1F, then the 8 users' records ($D20) and names ($DA0-$E1F). ROMs with 30 or 34 teams kept that,
; so later teams' records went over other records, or outside the save memory. Here the first 28 teams, the users and
; the names stay where they are, so saves carry over both ways; teams 28-33 get the unused bytes after the names: player
; records at $E20-$108F, crowd records at $1090-$10EF.
; Also changed in the game: PlayerRecordIO's table address ($F9BA8) to .slots; the loops that take a replaced user name
; out of the records (WriteNameRecord, $FBA76) and look for the loudest crowd (GetLeagueCrowdRecord, $FEC5E) go through
; 34 teams. With fewer teams the extra records are all 0: no record.

ReadSRAM	equ	$1A244

; CrowdRecordIO's addi.l #$B60,d0 ($F9BF0). In: d0 = team * 16. Out: d0 = the save byte.
.crowd		addi.l	#$B60,d0
		cmpi.l	#$D20,d0
		blo.s	.first28
		addi.l	#$1090-$D20,d0
.first28	rts

; WriteNameRecord's jsr ReadSRAM for the player records ($FBA8E): after team 27's comes team 28's.
.players	cmpi.l	#$B60,d0
		bne.s	.read
		move.w	#$E20,d0
.read		jmp	(ReadSRAM).l

; and for the crowd records ($FBADA).
.crowds		cmpi.l	#$D20,d0
		bne.s	.read2
		move.w	#$1090,d0
.read2		jmp	(ReadSRAM).l

; Each team's first player record, in records of 4 bytes.
.slots		dc.w	0,26,52,78,104,130,156,182,208,234,260,286,312,338
		dc.w	364,390,416,442,468,494,520,546,572,598,624,650,676,702
		dc.w	904,930,956,982,1008,1034
