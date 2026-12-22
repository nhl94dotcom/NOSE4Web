; NOSE4Web's practice mode (NHL 94 Genesis). The source of PRACTICE_CODE in src/core/practice68k.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- practice68k.asm,practice68k.bin
; Position independent; NOSE4Web puts the pause list's address at OrigList and the list after it at List.
;
; Practice is a sixth Play Mode (OptPlayMode 5) on the Game Setup screen. It plays as the shootout (SetupStart makes
; both OptPlayMode 0 with gmode2 bit 0, and the menu treats 5 as it treats 4: NOSE4Web turns each cmpi.w #4 test's
; beq into bge and bne into blt), but the home team shoots every time, the shooters in turn, and it never ends: Pause
; > End Practice goes back to Game Setup. One - Home shoots against the computer's goalie, One - Visitor plays goal,
; Two - Head to Head has the second pad in goal. Built from Match Viewer's reading of the code (2026-12-21).
; Entries (each a bra.w):
;   +0  SetupStart's move.w (OptPlayMode).w,(TempOptPlayMode).w ($F847A), which every game start passes: clears FLAG,
;       and in Practice sets it (and in One - Visitor makes the goalies Manual). The first two versions hooked the
;       shootout-only move.w #0,(OptPlayMode).w at $F848A, so a later season shootout in the same session still had
;       FLAG and ran as a practice (found in the review of 2026-12-22).
;   +4  EndPenaltyShotPlay's jsr (CountShootoutGoals).l ($F3DC), after each attempt: in Practice the next shooter of
;       the same team; else CountShootoutGoals (whose first test the NHL shootout option hooks).
;   +8  Pausemode's movea.l #PauseMenuItems,a0 ($7D2E), the shootout's list: in Practice the list after OrigList,
;       PauseMenuItems' items and End Practice.
;   +12 PrintOptionValue's jmp print ($F7BF4): the Play Mode line's 'Practice' (the values are a chain of Strings
;       with no room for a sixth).
;   +16 ChangeOption's move.w (OptPlayMode).w,d0 / add.w d2,d0 ($F7952; its bpl.w .0 becomes bra.w .1 and the
;       restore's bne.w .2 at $F7990 bra.w .2): saves User Records, Penalties and Line Changes on going from a game
;       mode (0-3) to Shootout or Practice, and puts them back on leaving them; not between Shootout and Practice.
;       d0 and d2 are on the stack (movem.w at .1).
;   +20 End Practice, the pause item: back to Game Setup (ExitToOpening, as the shootout's end; Opening2 resets the
;       stack and the game's variables).

OPTPLAYMODE	equ	$FFFFD048
TEMPPLAYMODE	equ	$FFFFD074	; TempOptPlayMode: the mode SetupStart keeps, put back after the game
OPTNOP		equ	$FFFFD04A	; Players: 2 One - Visitor (with 4-Way Play too)
GOALIEMODE1	equ	$FFFFD05A	; then goaliemode2: SetupStart copies OptGoalie (0 Manual, 1 Auto) to both
OPTUSERREC	equ	$FFFFD054
OPTPEN		equ	$FFFFD056
OPTLINE		equ	$FFFFD058
TMPUSERREC	equ	$FFFFD05E
TMPPEN		equ	$FFFFD060
TMPLINE		equ	$FFFFD062
GMODE2		equ	$FFFFC2FA	; byte: bit 0 shootout
SHOOTOUTTEAM	equ	$FFFFD594
HOMESHOOTNUM	equ	$FFFFD586
SFLAGS		equ	$FFFFC2EC
VCTRL		equ	$C00004
FLAG		equ	$FFFFFD02	; MAGIC in Practice
MAGIC		equ	$5052

CountGoals	equ	$FC516		; CountShootoutGoals
ExitToOpening	equ	$172E4
PrintStr	equ	$11BA4		; the game's print

		bra.w	Start
		bra.w	Count
		bra.w	Pause
		bra.w	Print
		bra.w	Mode
		bra.w	End

Start
		move.w	(OPTPLAYMODE).w,(TEMPPLAYMODE).w	; the instruction the jsr took the place of
		clr.w	(FLAG).w		; every game starts out of Practice (a season shootout is no practice)
		cmpi.w	#5,(OPTPLAYMODE).w
		bne.s	.x
		move.w	#MAGIC,(FLAG).w
		cmpi.w	#2,(OPTNOP).w		; One - Visitor: the person plays goal,
		bne.s	.x
		clr.l	(GOALIEMODE1).w		; so Manual Control (goaliemode1 and 2: 0), as the menu's Manual
.x		rts

Count
		btst	#0,(GMODE2).w
		beq.s	.game
		cmpi.w	#MAGIC,(FLAG).w
		bne.s	.game
		addq.w	#1,(HOMESHOOTNUM).w	; the next of the 5 shooters, the home team again
		cmpi.w	#5,(HOMESHOOTNUM).w
		blt.s	.x
		clr.w	(HOMESHOOTNUM).w
.x		rts
.game		jmp	(CountGoals).l

Pause
		movea.l	OrigList(pc),a0
		cmpi.w	#MAGIC,(FLAG).w
		bne.s	.x
		lea	List(pc),a0
.x		rts

Print
		tst.w	d7
		bne.s	.x
		cmpi.w	#5,(OPTPLAYMODE).w
		bne.s	.x
		lea	PracticeTxt(pc),a1
.x		jmp	(PrintStr).l

Mode
		move.l	d1,-(sp)
		move.w	(OPTPLAYMODE).w,d1	; the mode before
		move.w	d1,d0
		add.w	d2,d0
		bpl.s	.0
		moveq	#5,d0
.0		cmp.w	#6,d0
		blt.s	.1
		moveq	#0,d0			; d0 = the mode after
.1		cmp.w	#4,d1
		bge.s	.old
		cmp.w	#4,d0
		blt.s	.x
		move.w	(OPTUSERREC).w,(TMPUSERREC).w
		move.w	(OPTPEN).w,(TMPPEN).w
		move.w	(OPTLINE).w,(TMPLINE).w
		bra.s	.x
.old		cmp.w	#4,d0
		bge.s	.x
		move.w	(TMPUSERREC).w,(OPTUSERREC).w
		move.w	(TMPPEN).w,(OPTPEN).w
		move.w	(TMPLINE).w,(OPTLINE).w
.x		move.l	(sp)+,d1
		rts

End
		clr.w	(FLAG).w		; out of Practice (Opening2 does not clear $FFFD02)
		move.w	#$9100,(VCTRL).l	; the pause's window off, as Pausemode's ending
		move.w	#$9200,(VCTRL).l
		bclr	#0,(SFLAGS).w		; sfpz
		jmp	(ExitToOpening).l

PracticeTxt	dc.w	22
		dc.b	'Practice            '
OrigList	dc.l	0
List
