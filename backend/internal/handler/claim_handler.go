package handler

import (
	"github.com/labstack/echo/v4"
	"github.com/myankoi/ktemu/backend/internal/domain"
	appmw "github.com/myankoi/ktemu/backend/internal/middleware"
	"github.com/myankoi/ktemu/backend/internal/service"
)

type ClaimHandler struct {
	claimService *service.ClaimService
}

func NewClaimHandler(claimService *service.ClaimService) *ClaimHandler {
	return &ClaimHandler{claimService: claimService}
}

type submitClaimReq struct {
	Answers []service.ClaimAnswerInput `json:"answers"`
}

func (h *ClaimHandler) SubmitClaim(c echo.Context) error {
	user := appmw.CurrentUser(c)
	var req submitClaimReq
	if err := c.Bind(&req); err != nil {
		return domain.ErrValidation("Format body JSON tidak valid", nil)
	}

	claim, err := h.claimService.SubmitClaim(c.Request().Context(), service.SubmitClaimInput{
		ItemID:     c.Param("id"),
		ClaimantID: user.ID,
		Answers:    req.Answers,
		IPAddress:  c.RealIP(),
	})
	if err != nil {
		return err
	}
	return Created(c, map[string]any{"claim": claim})
}

func (h *ClaimHandler) ListMine(c echo.Context) error {
	user := appmw.CurrentUser(c)
	claims, err := h.claimService.ListMyClaims(c.Request().Context(), user.ID)
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"claims": claims})
}

func (h *ClaimHandler) ListIncoming(c echo.Context) error {
	user := appmw.CurrentUser(c)
	claims, err := h.claimService.ListIncomingClaims(c.Request().Context(), user.ID, c.QueryParam("item_id"))
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"claims": claims})
}

func (h *ClaimHandler) ListByItem(c echo.Context) error {
	user := appmw.CurrentUser(c)
	claims, err := h.claimService.ListIncomingClaims(c.Request().Context(), user.ID, c.Param("id"))
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"claims": claims})
}

type reviewClaimReq struct {
	Decision   string `json:"decision"`
	MeetupNote string `json:"meetup_note"`
	ReviewNote string `json:"review_note"`
}

func (h *ClaimHandler) Review(c echo.Context) error {
	user := appmw.CurrentUser(c)
	var req reviewClaimReq
	if err := c.Bind(&req); err != nil {
		return domain.ErrValidation("Format body JSON tidak valid", nil)
	}

	claim, err := h.claimService.ReviewClaim(c.Request().Context(), service.ReviewClaimInput{
		ClaimID:    c.Param("id"),
		FinderID:   user.ID,
		Decision:   req.Decision,
		MeetupNote: req.MeetupNote,
		ReviewNote: req.ReviewNote,
		IPAddress:  c.RealIP(),
	})
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"claim": claim})
}

type cancelClaimReq struct {
	Reason string `json:"reason"`
}

func (h *ClaimHandler) Cancel(c echo.Context) error {
	user := appmw.CurrentUser(c)
	var req cancelClaimReq
	_ = c.Bind(&req)

	if err := h.claimService.CancelClaim(c.Request().Context(), c.Param("id"), user.ID, req.Reason, c.RealIP()); err != nil {
		return err
	}
	return OK(c, map[string]any{"cancelled": true})
}

func (h *ClaimHandler) GetTicket(c echo.Context) error {
	user := appmw.CurrentUser(c)
	ticket, err := h.claimService.GetClaimTicket(c.Request().Context(), c.Param("id"), user.ID, c.RealIP())
	if err != nil {
		return err
	}
	return OK(c, ticket)
}

type verifyHandoverReq struct {
	QRPayload string `json:"qr_payload"`
	ShortCode string `json:"short_code"`
}

func (h *ClaimHandler) VerifyHandover(c echo.Context) error {
	user := appmw.CurrentUser(c)
	var req verifyHandoverReq
	if err := c.Bind(&req); err != nil {
		return domain.ErrValidation("Format body JSON tidak valid", nil)
	}

	res, err := h.claimService.VerifyHandover(c.Request().Context(), service.VerifyHandoverInput{
		FinderID:  user.ID,
		QRPayload: req.QRPayload,
		ShortCode: req.ShortCode,
		IPAddress: c.RealIP(),
	})
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"handover": res})
}
