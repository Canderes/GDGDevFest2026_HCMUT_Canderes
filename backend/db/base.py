"""SQLAlchemy 2.0 Declarative Base shared across M0, M1, and M2."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Shared declarative base for all Canderes StudyOS ORM models."""
