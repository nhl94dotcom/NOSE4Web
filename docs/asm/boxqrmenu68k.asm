; NOSE4Web's box-score QR code from the end-of-game menu, and after the three stars (NHL 94 Genesis). The source of
; QR_MENU_CODE in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- boxqrmenu68k.asm,boxqrmenu68k.bin
; Two entries (bra.w):
;   +0  the menu item "QR Code", last in NOSE4Web's copies of ExitGameText and ExitGameTextPO (Intermission's
;       .sslist entries at $131DC and $131F0 point to the copies, which follow show)
;   +4  Intermission's jsr UpdateRecords ($130F6), which runs only at the end of the game (gsp 4): with "Show after
;       the game" on, it becomes jsr here
; show: the box-score QR code's ShowCode (its code + $42, docs/asm/boxqr68k.asm), written by NOSE4Web.

gmode2		equ	$FFFFC2FA	; bit 0: a Shootout mode game
SetupScreen	equ	$9BD8		; the stats screens' start: blank, 40 cells, the background (rows d0 to d1)
ExitStatsScreen	equ	$9CD8		; blank, the rink back, rts
UpdateRecords	equ	$F9CDE

		bra.w	menu
		bra.w	after

; The screen as Player Stats sets it up, the code until a button, then back as from a stats screen.
menu		moveq	#$D,d0
		moveq	#$16,d1
		jsr	(SetupScreen).l
		movea.l	show(pc),a0
		jsr	(a0)
		jmp	(ExitStatsScreen).l

; At the end of the game: the records as before, then the code, but not after a Shootout mode game.
after		jsr	(UpdateRecords).l
		btst	#0,(gmode2).w
		bne.s	.out
		movem.l	d0-d7/a0-a6,-(sp)
		bsr.s	menu
		movem.l	(sp)+,d0-d7/a0-a6
.out		rts

		even
show		dc.l	0
