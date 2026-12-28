; NOSE4Web's Record Holders crash fix for NHL 94 Genesis. The source of RECORD_HOLDERS_CODE in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- recordholders68k.asm,recordholders68k.bin
; Reached by jsr from RecordHoldersScreen's move.w #0,d0 / move.w #$1A,d1 ($FBC14). The screen reads the records without
; looking whether the save memory works; without it they are whatever the console reads there, and a team number out of
; range is an address error. PlayerCards ($FA07E) returns at once when ValidSRAM is negative; so does this screen now.

ValidSRAM	equ	$FFFFD458

		tst.w	(ValidSRAM).w
		bpl.s	.ok
		addq.l	#4,sp			;back to the menu
		rts
.ok
		move.w	#0,d0
		move.w	#$1A,d1
		rts
