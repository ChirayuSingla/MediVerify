from app.schemas import Patient
from app.services.safety import safety_check


def test_documented_warfarin_interaction(db, med):
    result = safety_check([med], Patient(current_medicines=["warfarin 5 mg"]), db)
    finding = next(f for f in result.findings if f.category == "potential_interaction")
    assert finding.evidence[0].id == "ibuprofen-label"
    assert "bleeding" in finding.explanation
    assert result.status == "INCOMPLETE"


def test_allergy_and_cabg_contraindications(db, med):
    result = safety_check([med], Patient(allergies=["aspirin"], conditions=["CABG"]), db)
    assert len([f for f in result.findings if f.category == "contraindication"]) == 2


def test_conditions_age_and_pregnancy(db, med):
    result = safety_check(
        [med], Patient(age=70, conditions=["kidney disease"], pregnancy="yes", breastfeeding="yes"), db
    )
    assert {"age_precaution", "condition_precaution", "pregnancy_precaution", "breastfeeding_precaution"} <= {
        f.category for f in result.findings
    }


def test_duplicate_is_current_use_not_comparison_pair(db, med):
    no_duplicate = safety_check([med, med], Patient(), db)
    assert not any(f.category == "duplicate_ingredient" for f in no_duplicate.findings)
    duplicate = safety_check([med, med], Patient(current_medicines=["ibuprofen"]), db)
    assert len([f for f in duplicate.findings if f.category == "duplicate_ingredient"]) == 1


def test_unknown_brands_not_guessed(db, med):
    result = safety_check([med], Patient(current_medicines=["warfarin-like brand"]), db)
    assert not any(f.category == "potential_interaction" for f in result.findings)
    assert result.unresolved


def test_different_route_does_not_apply_oral_label(db, med):
    med.route = "topical"
    med.form = "cream"
    result = safety_check([med], Patient(current_medicines=["warfarin"]), db)
    assert result.findings == []


def test_demo_never_produces_clinical_recommendations(db, med):
    med.product_id = "demo-ibu"
    result = safety_check([med], Patient(allergies=["ibuprofen"], current_medicines=["warfarin"]), db)
    assert result.findings == []
    assert "Synthetic" in result.unresolved[0]
