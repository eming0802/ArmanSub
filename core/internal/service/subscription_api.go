package service

import (
	"encoding/json"
	"errors"
	"net/http"
	"path/filepath"

	"github.com/armanlife/arman-vpn-client/core/internal/subscription"
)

func (d *Daemon) subscriptionStore() (*subscription.Store, error) {
	return subscription.OpenStore(filepath.Join(d.paths.Dir, "subscriptions.json"))
}

func subError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, subscription.ErrNotFound):
		writeErrorCode(w, http.StatusNotFound, "not_found", err.Error())
	case errors.Is(err, subscription.ErrAlreadyExists):
		writeErrorCode(w, http.StatusConflict, "already_exists", err.Error())
	case errors.Is(err, subscription.ErrGroupDisabled):
		writeErrorCode(w, http.StatusForbidden, "group_disabled", err.Error())
	default:
		writeErrorCode(w, http.StatusBadRequest, "bad_request", err.Error())
	}
}

func (s *dashboardServer) handleSubscriptions(w http.ResponseWriter, r *http.Request) {
	store, err := s.d.subscriptionStore()
	if err != nil {
		writeErrorCode(w, http.StatusInternalServerError, "internal", err.Error())
		return
	}
	groups, err := store.List()
	if err != nil {
		subError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"groups": groups, "formats": subscription.AllFormats(), "regions": s.d.regionCodes()})
}

func (s *dashboardServer) handleSubscriptionCreate(w http.ResponseWriter, r *http.Request) {
	var in struct {
		subscription.Group
		Regions []string `json:"regions"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	store, err := s.d.subscriptionStore()
	if err != nil {
		writeErrorCode(w, http.StatusInternalServerError, "internal", err.Error())
		return
	}
	group := in.Group
	if len(group.Nodes) == 0 && len(in.Regions) > 0 {
		group.Nodes = s.d.regionNodes(in.Regions)
	}
	created, err := store.Create(group)
	if err != nil {
		subError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, created)
}

func (s *dashboardServer) handleSubscriptionUpdate(w http.ResponseWriter, r *http.Request) {
	var in struct {
		subscription.Group
		Regions []string `json:"regions"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	in.Group.ID = r.PathValue("id")
	store, err := s.d.subscriptionStore()
	if err != nil {
		writeErrorCode(w, http.StatusInternalServerError, "internal", err.Error())
		return
	}
	if len(in.Group.Nodes) == 0 && len(in.Regions) > 0 {
		in.Group.Nodes = s.d.regionNodes(in.Regions)
	}
	updated, err := store.Update(in.Group)
	if err != nil {
		subError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

func (s *dashboardServer) handleSubscriptionDelete(w http.ResponseWriter, r *http.Request) {
	store, err := s.d.subscriptionStore()
	if err != nil {
		writeErrorCode(w, http.StatusInternalServerError, "internal", err.Error())
		return
	}
	if err := store.Delete(r.PathValue("id")); err != nil {
		subError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *dashboardServer) handleSubscriptionEnabled(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Enabled bool `json:"enabled"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	store, err := s.d.subscriptionStore()
	if err != nil {
		writeErrorCode(w, http.StatusInternalServerError, "internal", err.Error())
		return
	}
	group, err := store.SetEnabled(r.PathValue("id"), in.Enabled)
	if err != nil {
		subError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, group)
}

// handleSubscriptionLink serves /app/sub/{id}?format=... The group ID is
// the token; disabled groups return 403, unknown IDs 404.
func (s *dashboardServer) handleSubscriptionLink(w http.ResponseWriter, r *http.Request) {
	store, err := s.d.subscriptionStore()
	if err != nil {
		writeErrorCode(w, http.StatusInternalServerError, "internal", err.Error())
		return
	}
	group, err := store.Get(r.PathValue("id"))
	if err != nil {
		subError(w, err)
		return
	}
	if !group.Enabled {
		writeError(w, http.StatusForbidden, "subscription disabled")
		return
	}
	format, err := subscription.ParseFormat(r.URL.Query().Get("format"))
	if err != nil {
		subError(w, err)
		return
	}
	result, err := subscription.Generate(group, format, r.UserAgent())
	if err != nil {
		subError(w, err)
		return
	}
	w.Header().Set("Content-Type", result.Format.ContentType())
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(result.Body))
}

var _ = json.Marshal
