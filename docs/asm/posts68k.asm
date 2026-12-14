; NOSE4Web's posts count (NHL 94 Genesis): each team's shots off the post or the crossbar, a "Posts" row in Game
; Stats. The source of POSTS_CODE in src/core/hacks.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- posts68k.asm,posts68k.bin
; Six entries (bra.w), reached by jsr from:
;   +0   checkgoal's .deflectsf ($14724): bsr.w ChkShotStat / move.w #$25,-(sp) (the post sound), + nop
;   +4   StartGame ($7746): clr.l ($DEA4).w / clr.l ($DEAC).w
;   +8   DisplayStats ($FDE5E): moveq #$E,d6 / lea TeamStatTextTbl(pc),a1
;   +$C  DisplayStats ($FDE6C): move.w #$A,d6 / lea TeamStatTextTblNoPen(pc),a1, + nop
;   +$10 StatScrollRow ($FDD92): move.w (VertLineScrolling).w,d3 / lsr.w #4,d3
;   +$14 StatScrollRowEnd ($FDD9C): the same
; NOSE4Web appends the two row tables at tables: the ROM's own (with penalties, then without), each with Posts after
; Shots and the Give/Takeaways and Blocked Shots rows when those are on, each ended by a 0 word.
; Game Stats' rows are on plane B, 32 cells high: 16 rows of 2 cells. With more than 16 rows, the first 16 are drawn
; at the start, and a row is drawn in its place (row mod 16) as the scroll is about to show it: the row above when a
; scroll up starts, the row 9 below the top when a scroll down starts. The window plane covers the rest.

lastplayer	equ	$FFFFBEDA	; the last player to shoot, pass or lose the puck (SCnum)
gmode		equ	$FFFFC2EA	; bit 0 clock stopped, bit 4 highlight
gmode2		equ	$FFFFC2FA	; bit 0 shootout
SortCords	equ	$FFFFB04A	; objects, $80 bytes each; pflags +$62, bit 6 visitors
homePosts	equ	$FFFFE906	; home team struct ($FFC6CE) + $2238
awayPosts	equ	$FFFFEC6A	; visitors' team struct ($FFCA32) + $2238
OptPen		equ	$FFFFD056
matchupvis	equ	$FFFFD59E	; StatsReport's scroll limit
VertLine	equ	$FFFFD5AE	; StatsReport's scroll
printx		equ	$FFFFB028
printy		equ	$FFFFB02A
ChkShotStat	equ	$12F30
printz		equ	$11B92
print		equ	$11BA4
StatRow		equ	$FDE74		; DisplayStats' .row: one row a1 at printy, then dbf d6

		bra.w	count
		bra.w	clear
		bra.w	tblA
		bra.w	tblB
		bra.w	rowUp
		bra.w	rowDown

; A puck off the post or the crossbar, with the clock running, not in a highlight or a shootout: a post for the
; team of lastplayer.
count		jsr	(ChkShotStat).l
		btst	#0,(gmode).w
		bne.s	.push
		btst	#4,(gmode).w
		bne.s	.push
		btst	#0,(gmode2).w
		bne.s	.push
		movem.l	d0/a0,-(sp)
		move.w	(lastplayer).w,d0
		cmpi.w	#11,d0
		bhi.s	.done
		lsl.w	#7,d0
		lea	(SortCords).w,a0
		btst	#6,$62(a0,d0.w)
		lea	(homePosts).w,a0
		beq.s	.add
		lea	(awayPosts).w,a0
.add		addq.w	#1,(a0)
.done		movem.l	(sp)+,d0/a0
; The move.w #$25,-(sp) the hook replaced: the word goes under the return address.
.push		subq.l	#2,sp
		move.l	2(sp),(sp)
		move.w	#$25,4(sp)
		rts

clear		clr.l	($FFFFDEA4).w
		clr.l	($FFFFDEAC).w
		clr.w	(homePosts).w
		clr.w	(awayPosts).w
		rts

; a1 = the table for OptPen (tables: the first when it is not 0, else the one after the first's 0 word).
pick		lea	tables(pc),a1
		tst.w	(OptPen).w
		bne.s	.got
.past		move.w	(a1),d0
		addq.l	#2,a1
		tst.w	d0
		beq.s	.got
		lea	2(a1,d0.w),a1
		bra.s	.past
.got		rts

; The table, d6 = the rows to draw now - 1 (16 at most), and the scroll limit for all of them: (rows - 8) * 16.
; Both places do the same (the second, reached only with OptPen 0, sets what the first did).
tblA
tblB		bsr.s	pick
		movea.l	a1,a0
		moveq	#-1,d6
.count		move.w	(a0),d0
		beq.s	.end
		adda.w	d0,a0
		addq.l	#4,a0
		addq.w	#1,d6
		bra.s	.count
.end		move.w	d6,d0
		subq.w	#7,d0
		lsl.w	#4,d0
		move.w	d0,(matchupvis).w
		cmpi.w	#15,d6
		ble.s	.ok
		moveq	#15,d6
.ok		rts

rowUp		move.w	(VertLine).w,d3
		lsr.w	#4,d3
		bra.s	draw
rowDown		move.w	(VertLine).w,d3
		lsr.w	#4,d3
		addi.w	#9,d3
draw		movem.l	d0-d7/a0-a6,-(sp)
		bsr.s	pick
		movea.l	a1,a0
		moveq	#0,d1
.rows		move.w	(a0),d0
		beq.s	.counted
		adda.w	d0,a0
		addq.l	#4,a0
		addq.w	#1,d1
		bra.s	.rows
.counted	cmpi.w	#16,d1
		ble.s	.out
		cmp.w	d1,d3
		bhs.s	.out
		move.w	d3,d2
		bra.s	.next
.skip		move.w	(a1),d0
		adda.w	d0,a1
		addq.l	#4,a1
.next		dbf	d2,.skip
		andi.w	#15,d3
		add.w	d3,d3			; its place: 2 cells a row
		movem.l	d3/a1,-(sp)
		jsr	(printz).l
		dc.w	$0006,$BE00,$0000	; String CC_Font2Pri,0,0, as DisplayStats
		move.l	(sp),d3
		clr.w	(printx).w
		move.w	d3,(printy).w
		lea	blank(pc),a1		; clear the row's line first
		jsr	(print).l
		movem.l	(sp)+,d3/a1
		move.w	d3,(printy).w
		moveq	#0,d6
		jsr	(StatRow).l
.out		movem.l	(sp)+,d0-d7/a0-a6
		move.w	(VertLine).w,d3
		lsr.w	#4,d3
		rts

blank		dc.w	42
		dcb.b	40,' '
tables
