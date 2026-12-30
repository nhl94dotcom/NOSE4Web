; NOSE4Web's automatic goal replay (NHL 94 Genesis). The source of GOAL_REPLAY_CODE in src/core/goalreplay68k.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- goalreplay68k.asm,goalreplay68k.bin
; Position independent; it calls the game's own routines at their retail addresses.
;
; After a normal goal the instant replay plays the last few seconds once by itself, then the game goes on to the
; face-off. Any new press of A, B, C or Start on any pad (3 and 4 with the 4 Way Play) ends it. No replay after a
; penalty shot or shootout goal, or in a highlight. Built from Match Viewer's reading of the code (2026-12-21).
; Entries (each a bra.w):
;   +0  Goal's .7 btst #gmclock,(gmode).w ($1481E), a normal goal (penalty shots and shootouts branch past it):
;       stops recording shortly after the goal, as EndPenaltyShotPlay does for a penalty shot, so the buffer keeps
;       the play before the goal rather than the celebration (replaydelay under $1E: a delayed penalty's side-on
;       view comes 32 frames after the goal), and marks the goal, with the goals there will be once it is counted: the
;       game never clears the mark, so one left by a game ended in the celebration would otherwise replay at the next
;       game's first whistle (the first version, GOAL_REPLAY_CODE_FIRST). Returns Z as the game's btst leaves it.
;   +4  InProgress's .4 bclr #6,(BA_PS_flags).w ($123BC), once the whistle's countdown, the referee and PenBuf are
;       done and before puckfaceoff's first call (so before the period's end, overtime's and the game's): plays the
;       replay if the goal was marked. Every register is kept (d7 is still used by periodicevents) and OldVcount is
;       set afterwards. The display is the pause menu's: Pausemode's start (sfpz set, sflags saved, the window over
;       the screen), ReplayMode's start and exit, and Pausemode's ending, which puts back the side-on view when a
;       penalty has it up (ReplayMode's own SetHor would draw the side-on rink).

GMODE		equ	$FFFFC2EA	; byte: bit 0 clock stopped, bit 4 highlight
SFLAGS		equ	$FFFFC2EC	; byte: bit 0 sfpz, 5 sfscrl, 7 sfhor
SFLAGS2		equ	$FFFFC2EE	; byte: bit 2 sf2drec, 3 sf2replay
SFLAGS3		equ	$FFFFC2F0	; byte: bit 1 sf3rmplay, 5 sf3track
SFLAGS4		equ	$FFFFC2F4	; byte: bit 4 reverse angle
BAPSFLAGS	equ	$FFFFC2F2
DISFLAGS	equ	$FFFFBF78	; byte: bit 3 dfclock, 4 face-off showing
REPLAYDELAY	equ	$FFFFDEF0
RECBPR		equ	$FFFFB036
VCOUNT		equ	$FFFFB03E
OLDVCOUNT	equ	$FFFFB040
PALCOUNT	equ	$FFFFBD26
PADCTRLBITS	equ	$FFFFBE78
PADCONT		equ	$FFFFBE7A	; 6 words
REPLAYACTIVE	equ	$FFFFBE1E
REPLAYICON	equ	$FFFFDEB4	; replayicontimer
FOURWAY		equ	$FFFFD046
VMMAP3		equ	$FFFFB00C
EXTRACHARS	equ	$FFFFB026
NETS		equ	$FFFFB64A	; SortCords + 12 * SCstruct: the nets, objects 12 and 13
OLDFRAME	equ	8
VCTRL		equ	$C00004
GMODE2		equ	$FFFFC2FA	; byte: bit 0 shootout
HOMESCORE	equ	$FFFFC6DA	; tmstruct + tmscore
AWAYSCORE	equ	$FFFFCA3E	; awtmstruct + tmscore
FLAG		equ	$FFFFFD00	; while a marked goal waits for its replay: MAGIC + both teams' goals once it is counted
MAGIC		equ	$4700		; (the first version had $4752 and no goals)
REWIND		equ	220		; records before the goal's (a record a game loop, about 1.2 frames)

forceblack	equ	$10F32
ClrHor		equ	$12B40
SetHor		equ	$12B94
DoFill		equ	$11544
DecompGfx	equ	$11738		; DecompressGraphicsPlain
ReplayMapAt	equ	$A006		; in ReplayMode's movea.l #ReplayMap+8,a2 ($A004), so a league ROM's own place
ShowReplayIcon	equ	$A448
EraseReplayIcon	equ	$A48A
suba4		equ	$A4F6
adda4		equ	$A528
RestoreFrame	equ	$A68C		; RestoreReplayFrame
SprSort		equ	$1702E
setvideo	equ	$15EC0
ReadJoy1	equ	$11340
ReadJoy2	equ	$11358
ReadJoy3	equ	$11370
ReadJoy4	equ	$11388
ReloadRink	equ	$9CDC		; ReloadRinkGraphics
EASportsMap	equ	$16CAC		; setupEASportsMap
ReloadEnergy	equ	$16CC4		; ReloadEnergyBarTiles
ReloadCrowd	equ	$16CD2		; ReloadCrowdTiles
ReloadRef	equ	$16CEE		; ReloadRefTiles
ReloadRefHor	equ	$16CE0		; ReloadRefHorTiles
ReloadFOMap	equ	$16D0A		; ReloadFaceOffMap
ReloadFOTiles	equ	$16CFC		; ReloadFaceOffTiles
printscores1	equ	$12C04

		bra.w	Mark
		bra.w	Replay

Mark
		btst	#0,(GMODE).w
		bne.s	.x			; the clock is stopped: no goal
		btst	#4,(GMODE).w
		bne.s	.z			; a highlight
		move.w	#$A,(REPLAYDELAY).w
		bset	#2,(SFLAGS2).w		; sf2drec
		move.w	d0,-(sp)
		move.w	#MAGIC+1,d0
		add.w	(HOMESCORE).w,d0
		add.w	(AWAYSCORE).w,d0
		move.w	d0,(FLAG).w
		move.w	(sp)+,d0
.z		btst	#0,(GMODE).w		; Z as the game's own btst
.x		rts

Replay
		bclr	#6,(BAPSFLAGS).w	; the instruction the jsr took the place of
		tst.w	(FLAG).w
		beq.s	.x
		movem.l	d0-d7/a0-a6,-(sp)
		move.w	#MAGIC,d0
		add.w	(HOMESCORE).w,d0
		add.w	(AWAYSCORE).w,d0
		sub.w	(FLAG).w,d0		; 0 for this game's marked goal
		clr.w	(FLAG).w
		tst.w	d0
		bne.s	.no			; a mark from a game that was ended
		btst	#4,(GMODE).w
		bne.s	.no			; a highlight
		btst	#0,(GMODE2).w
		bne.s	.no			; a shootout (Practice too): the same, before its first goal
		bsr.s	Play
		move.w	(VCOUNT).w,(OLDVCOUNT).w
.no		movem.l	(sp)+,d0-d7/a0-a6
.x		rts

Play
		; Pausemode's start: the vblank leaves the clock alone, ClrHor and SetHor their erase.
		jsr	(forceblack).l
		bset	#0,(SFLAGS).w		; sfpz
		move.w	(SFLAGS).w,-(sp)
		move.w	#$9100,(VCTRL).l	; the window over the screen, as the pause menu has it
		move.w	#$921C,(VCTRL).l
		; ReplayMode's start.
		move.w	(DISFLAGS).w,-(sp)
		bset	#3,(SFLAGS2).w		; sf2replay
		bclr	#4,(SFLAGS4).w		; normal angle
		jsr	(ClrHor).l
		move.w	#$400,d0
		move.w	(VMMAP3).w,d1
		move.w	#$7FF,d2
		jsr	(DoFill).l
		move.w	(EXTRACHARS).w,d4
		movea.l	(ReplayMapAt).l,a2	; ReplayMode's own movea.l #ReplayMap+8,a2
		jsr	(DecompGfx).l
		jsr	(ShowReplayIcon).l
		bclr	#5,(SFLAGS).w		; sfscrl
		bclr	#5,(SFLAGS3).w		; sf3track
		st	(REPLAYACTIVE).w
		movea.l	(RECBPR).w,a4
		move.w	#REWIND-1,d6
.rwd		move.w	d6,-(sp)
		jsr	(suba4).l
		move.w	(sp)+,d6
		tst.w	d7
		dbeq	d6,.rwd			; to REWIND records back, or the oldest
		jsr	(SprSort).l
		jsr	(setvideo).l
		bclr	#1,(SFLAGS3).w		; sf3rmplay
		clr.l	(PADCONT).w
		clr.l	(PADCONT+4).w
		clr.l	(PADCONT+8).w
		move.w	#$18,(PALCOUNT).w	; fade in
		bsr.w	Pads			; only presses from now on count
		moveq	#1,d7
.top		move.w	(VCOUNT).w,d0		; wait d7 frames
		sub.w	(OLDVCOUNT).w,d0
		cmp.w	d0,d7
		bhi.s	.top
		move.w	(VCOUNT).w,(OLDVCOUNT).w
		tst.w	(REPLAYICON).w
		bmi.s	.icon
		sub.w	d7,(REPLAYICON).w
		bpl.s	.icon
		clr.w	(REPLAYICON).w
		jsr	(EraseReplayIcon).l
.icon		move.w	#1,(NETS+OLDFRAME).w
		move.w	#1,(NETS+$80+OLDFRAME).w
		bsr.w	Pads
		andi.w	#$F0,d1			; A, B, C or Start
		bne.s	.end
		jsr	(adda4).l		; d7 = frames to the next record, 0 at the end
		move.w	d7,-(sp)
		jsr	(SprSort).l
		jsr	(setvideo).l
		move.w	(sp)+,d7
		bne.s	.top
.end
		; ReplayMode's exit, without its SetHor.
		jsr	(forceblack).l
		ori.w	#$F000,(PADCTRLBITS).w
		bclr	#5,(SFLAGS).w		; sfscrl
		movea.l	(RECBPR).w,a4
		bclr	#4,(SFLAGS4).w
		jsr	(RestoreFrame).l
		jsr	(SprSort).l
		bclr	#3,(SFLAGS2).w		; sf2replay
		move.w	(sp)+,(DISFLAGS).w
		jsr	(ReloadRink).l
		jsr	(EASportsMap).l
		jsr	(ReloadEnergy).l
		jsr	(ReloadCrowd).l
		jsr	(ReloadRef).l
		btst	#4,(DISFLAGS).w
		beq.s	.fo
		jsr	(ReloadFOMap).l
		jsr	(ReloadFOTiles).l
.fo
		; Pausemode's ending.
		move.w	(sp)+,(SFLAGS).w
		btst	#7,(SFLAGS).w		; sfhor: the side-on view was up
		beq.s	.clr
		jsr	(ReloadRefHor).l
		jsr	(SetHor).l
		bra.s	.hor
.clr		jsr	(ClrHor).l
.hor		move.w	#$9100,(VCTRL).l
		move.w	#$9200,(VCTRL).l
		bset	#3,(DISFLAGS).w		; dfclock
		bclr	#0,(SFLAGS).w		; sfpz
		jsr	(printscores1).l
		jsr	(setvideo).l
		move.w	#$18,(PALCOUNT).w
.wait		tst.w	(PALCOUNT).w
		bpl.s	.wait
		rts

; d1 = the new presses on every pad (ReadJoy: bits 4-7 the buttons). ReadJoy keeps each pad's last state, so a
; press that ends the replay is used up there.
Pads
		jsr	(ReadJoy1).l
		move.w	d1,d4
		jsr	(ReadJoy2).l
		or.w	d1,d4
		tst.w	(FOURWAY).w
		beq.s	.x
		jsr	(ReadJoy3).l
		or.w	d1,d4
		jsr	(ReadJoy4).l
		or.w	d1,d4
.x		move.w	d4,d1
		rts
