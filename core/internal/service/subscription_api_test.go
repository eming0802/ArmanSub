package service

import (
	"reflect"
	"testing"
)

func TestReconcileRegionCodes(t *testing.T) {
	live := []string{"HK", "JP", "SG"}
	if got := reconcileRegionCodes(true, []string{"JP"}, live); !reflect.DeepEqual(got, live) {
		t.Errorf("auto = %v, want %v", got, live)
	}
	if got := reconcileRegionCodes(false, []string{"JP", "XX", "HK", "JP"}, live); !reflect.DeepEqual(got, []string{"JP", "HK"}) {
		t.Errorf("manual = %v, want [JP HK]", got)
	}
	if got := reconcileRegionCodes(false, []string{"XX"}, live); len(got) != 0 {
		t.Errorf("all gone = %v, want empty", got)
	}
}
