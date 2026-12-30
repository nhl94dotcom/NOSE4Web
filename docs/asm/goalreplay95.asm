; NOSE4Web's automatic goal replay for NHL '95 (Genesis). The source of the two codes in src/core/goalreplay95.ts.
; Assembled with SNASM68k (assembler/Assembler.exe in the abdulahmad NHL94Genesis repository):
;   Assembler.exe /p /o l. /o op- /o os- /o ow- goalreplay95.asm,goalreplay95.bin
; Position independent; it calls the game's own routines at their addresses (the same in NHL_95 and the WN95HL's ROMs).
;
; After a normal goal the instant replay plays the last few seconds once by itself, then the game goes on to the
; face-off. Any new press of A, B, C or Start on any pad (3 and 4 with the 4 Way Play) ends it. No replay after a
; penalty shot or shootout goal, in a highlight or in Practice. NHL 94's (goalreplay68k.asm), with NHL '95's screen:
; RestoreGameScreen rebuilds all of it, before the replay as ReplayMode does and after it as Pausemode does.
; Two parts, each placed by itself:
;   Mark    Goal's .6 btst #gmclock,(gmode).w ($8C382), a normal goal (penalty shots and shootouts branch past it):
;           stops recording shortly after the goal, as EndPenaltyShotPlay does for a penalty shot, so the buffer keeps
;           the play before the goal rather than the celebration, and marks the goal, with the goals there will be
;           once it is counted (a mark left by a game that was ended is then no goal of the next one's). Returns Z as
;           the game's btst leaves it.
;   Replay  InProgress's .exit bclr #6,(BA_PS_flags).w ($894E0), once the whistle's countdown, the referee and PenBuf
;           are done and before the face-off's first call (so before the period's end, overtime's and the game's):
;           plays the replay if the goal was marked. In Practice and in a shootout it only drops the mark: one left by a
;           game ended before its first goal's face-off fits the score of their first goal (Match Viewer, 2026-12-30).
;           Every register is kept and OldVcount is set afterwards. The sound driver is left alone, where ReplayMode
;           and Pausemode start it again.

GMODE		equ	$FFFFBEF0	; byte: bit 0 clock stopped, bit 4 highlight
SFLAGS		equ	$FFFFBEF2	; byte: bit 0 sfpz, 5 sfscrl, 7 sfhor
SFLAGS2		equ	$FFFFBEF4	; byte: bit 2 sf2drec, 3 sf2replay
SFLAGS3		equ	$FFFFBEF6	; byte: bit 1 sf3rmplay, 5 sf3track
BAPSFLAGS	equ	$FFFFBEF8
SFLAGS4		equ	$FFFFBEFA	; byte: bit 4 reverse angle
SFLAGS5		equ	$FFFFBEFC	; byte: bit 0 the replay's banner is up
GMODE2		equ	$FFFFBF00	; byte: bit 0 shootout
SFLAGS9		equ	$FFFFBF06	; byte: bit 7 Practice
DISFLAGS	equ	$FFFFBB7E
HOMESCORE	equ	$FFFFC294	; tmstruct + tmscore
AWAYSCORE	equ	$FFFFC5FA	; AwShots + tmscore
REPLAYDELAY	equ	$FFFFDBB8
RECBPR		equ	$FFFFAC4E
VCOUNT		equ	$FFFFAC56
OLDVCOUNT	equ	$FFFFAC58
PALCOUNT	equ	$FFFFB940
PADCTRLBITS	equ	$FFFFBA76
PADCONT		equ	$FFFFBA7A	; 6 words
REPLAYACTIVE	equ	$FFFFBA70
REPLAYICON	equ	$FFFFDB7E	; replayicontimer
ICONCHARS	equ	$FFFFAC3A	; ReplayIconChars
FOURWAY		equ	$FFFFCC4A
VMMAP3		equ	$FFFFAC0C
SMALLFONT	equ	$FFFFAC16	; smallfontchars
EXTRACHARS	equ	$FFFFAC38
NETS		equ	$FFFFB262	; SortCords + 12 * SCstruct: the nets, objects 12 and 13
OLDFRAME	equ	8
VCTRL		equ	$C00004
FLAG		equ	$FFFFF820	; MAGIC while a marked goal waits for its replay
FLAGGOALS	equ	$FFFFF822	; both teams' goals once it is counted
MAGIC		equ	$4752
REWIND		equ	220		; records before the goal's (a record a game loop)

forceblack	equ	$7A02A
RestoreScreen	equ	$7EBBE		; RestoreGameScreen
DoFill		equ	$79902
DecompGfx	equ	$79AC0		; DecompressGraphicsPlain
ReplayMapAt	equ	$8D6FE		; in ReplayMode's movea.l #ReplayMap+8,a2 ($8D6FC), so a league ROM's own place
IconMapAt	equ	$8D70E		; in its movea.l #ReplayIconMap+8,a2 ($8D70C)
ShowReplayIcon	equ	$8DB0A
EraseReplayIcon	equ	$8DB40
suba4		equ	$8DBB0
adda4		equ	$8DBE2
RestoreFrame	equ	$8DD42		; RestoreReplayFrame
SprSort		equ	$A8E6
setvideo	equ	$A204
ReadJoy1	equ	$7A4B0
ReadJoy2	equ	$7A4C8
ReadJoy3	equ	$7A4E0
ReadJoy4	equ	$7A50C

Mark
		btst	#0,(GMODE).w
		bne.s	.x			; the clock is stopped: no goal
		btst	#4,(GMODE).w
		bne.s	.z			; a highlight
		btst	#7,(SFLAGS9).w
		bne.s	.z			; Practice
		move.w	#$A,(REPLAYDELAY).w
		bset	#2,(SFLAGS2).w		; sf2drec
		move.w	#MAGIC,(FLAG).w
		move.w	(HOMESCORE).w,(FLAGGOALS).w
		addq.w	#1,(FLAGGOALS).w
		move.w	d0,-(sp)
		move.w	(AWAYSCORE).w,d0
		add.w	d0,(FLAGGOALS).w
		move.w	(sp)+,d0
.z		btst	#0,(GMODE).w		; Z as the game's own btst
.x		rts

Replay
		bclr	#6,(BAPSFLAGS).w	; the instruction the jsr took the place of
		cmpi.w	#MAGIC,(FLAG).w
		bne.s	.x
		clr.w	(FLAG).w
		btst	#4,(GMODE).w
		bne.s	.x			; a highlight
		btst	#7,(SFLAGS9).w
		bne.s	.x			; Practice, and
		btst	#0,(GMODE2).w
		bne.s	.x			; a shootout: a mark from a game that was ended
		movem.l	d0-d7/a0-a6,-(sp)
		move.w	(HOMESCORE).w,d0
		add.w	(AWAYSCORE).w,d0
		cmp.w	(FLAGGOALS).w,d0
		bne.s	.no			; a mark from a game that was ended
		bsr.s	Play
.no		movem.l	(sp)+,d0-d7/a0-a6
.x		rts

Play
		; Pausemode's start.
		move.w	(SMALLFONT).w,-(sp)
		jsr	(forceblack).l
		bset	#0,(SFLAGS).w		; sfpz: the clock stays as it is
		move.w	(SFLAGS).w,-(sp)
		; ReplayMode's start.
		bclr	#0,(SFLAGS5).w
		move.w	(DISFLAGS).w,-(sp)
		bset	#3,(SFLAGS2).w		; sf2replay
		bclr	#4,(SFLAGS4).w		; normal angle
		jsr	(RestoreScreen).l
		move.w	#$9100,(VCTRL).l	; the window over the screen
		move.w	#$921C,(VCTRL).l
		move.w	#$400,d0
		move.w	(VMMAP3).w,d1
		move.w	#$7FF,d2
		jsr	(DoFill).l
		move.w	(EXTRACHARS).w,d4
		movea.l	(ReplayMapAt).l,a2
		jsr	(DecompGfx).l
		move.w	d4,(ICONCHARS).w
		movea.l	(IconMapAt).l,a2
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
		move.w	(VCOUNT).w,(OLDVCOUNT).w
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
		; ReplayMode's exit.
		jsr	(forceblack).l
		ori.l	#$F0000000,(PADCTRLBITS).w
		bclr	#5,(SFLAGS).w		; sfscrl
		movea.l	(RECBPR).w,a4
		bclr	#4,(SFLAGS4).w
		jsr	(RestoreFrame).l
		jsr	(SprSort).l
		bclr	#3,(SFLAGS2).w		; sf2replay
		move.w	(sp)+,(DISFLAGS).w
		; Pausemode's ending.
		move.w	(sp)+,(SFLAGS).w
		jsr	(RestoreScreen).l
		move.w	#$9100,(VCTRL).l
		move.w	#$9200,(VCTRL).l
		bclr	#0,(SFLAGS).w		; sfpz
		jsr	(setvideo).l
		move.w	#$18,(PALCOUNT).w
.wait		tst.w	(PALCOUNT).w
		bpl.s	.wait
		move.w	(VCOUNT).w,(OLDVCOUNT).w
		move.w	(sp)+,(SMALLFONT).w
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
