import json
import re
from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.db import ensure_default_profile, get_session
from app.models import (
    PitchProfile,
    PitchProfileCreate,
    PitchProfileUpdate,
    utcnow,
)


router = APIRouter(prefix="/api/profiles", tags=["profiles"])


def serialize_profile(p: PitchProfile) -> dict[str, Any]:
    return {
        "id": p.id,
        "name": p.name,
        "slug": p.slug,
        "product_name": p.product_name,
        "product_domain": p.product_domain,
        "sender_name": p.sender_name,
        "sender_role": p.sender_role,
        "value_prop": p.value_prop,
        "pricing_summary": p.pricing_summary,
        "has_free_tier": p.has_free_tier,
        "target_roles": json.loads(p.target_roles_json or "[]"),
        "cta_prompt": p.cta_prompt,
        "is_active": p.is_active,
        "updated_at": p.updated_at.isoformat(),
    }


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return slug or "pitch-profile"


@router.get("")
def list_profiles(session: Session = Depends(get_session)):
    ensure_default_profile(session)
    profiles = session.exec(select(PitchProfile).order_by(PitchProfile.id.asc())).all()  # type: ignore[arg-type]
    return [serialize_profile(p) for p in profiles]


@router.post("")
def create_profile(payload: PitchProfileCreate, session: Session = Depends(get_session)):
    base_slug = _slugify(payload.name)
    slug = base_slug
    idx = 2
    while session.exec(select(PitchProfile).where(PitchProfile.slug == slug)).first():
        slug = f"{base_slug}-{idx}"
        idx += 1

    if payload.activate:
        for existing in session.exec(select(PitchProfile).where(PitchProfile.is_active == True)).all():  # noqa: E712
            existing.is_active = False
            session.add(existing)

    profile = PitchProfile(
        name=payload.name.strip(),
        slug=slug,
        product_name=payload.product_name.strip(),
        product_domain=payload.product_domain.strip(),
        sender_name=payload.sender_name.strip() or "Founder",
        sender_role=payload.sender_role.strip() or "Founder",
        value_prop=payload.value_prop.strip(),
        pricing_summary=payload.pricing_summary.strip(),
        has_free_tier=payload.has_free_tier,
        target_roles_json=json.dumps(payload.target_roles),
        cta_prompt=payload.cta_prompt.strip(),
        is_active=payload.activate,
    )
    session.add(profile)
    session.commit()
    session.refresh(profile)
    return serialize_profile(profile)


@router.patch("/{profile_id}")
def update_profile(
    profile_id: int,
    payload: PitchProfileUpdate,
    session: Session = Depends(get_session),
):
    profile = session.get(PitchProfile, profile_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Pitch profile not found")

    if payload.name is not None:
        profile.name = payload.name.strip()
    if payload.product_name is not None:
        profile.product_name = payload.product_name.strip()
    if payload.product_domain is not None:
        profile.product_domain = payload.product_domain.strip()
    if payload.sender_name is not None:
        profile.sender_name = payload.sender_name.strip()
    if payload.sender_role is not None:
        profile.sender_role = payload.sender_role.strip()
    if payload.value_prop is not None:
        profile.value_prop = payload.value_prop.strip()
    if payload.pricing_summary is not None:
        profile.pricing_summary = payload.pricing_summary.strip()
    if payload.has_free_tier is not None:
        profile.has_free_tier = payload.has_free_tier
    if payload.target_roles is not None:
        profile.target_roles_json = json.dumps(payload.target_roles)
    if payload.cta_prompt is not None:
        profile.cta_prompt = payload.cta_prompt.strip()

    profile.updated_at = utcnow()
    session.add(profile)
    session.commit()
    session.refresh(profile)
    return serialize_profile(profile)


@router.post("/{profile_id}/activate")
def activate_profile(profile_id: int, session: Session = Depends(get_session)):
    profile = session.get(PitchProfile, profile_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Pitch profile not found")

    for existing in session.exec(select(PitchProfile).where(PitchProfile.is_active == True)).all():  # noqa: E712
        existing.is_active = False
        session.add(existing)

    profile.is_active = True
    profile.updated_at = utcnow()
    session.add(profile)
    session.commit()
    session.refresh(profile)
    return serialize_profile(profile)
