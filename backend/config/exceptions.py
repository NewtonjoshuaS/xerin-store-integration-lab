import logging

from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def safe_exception_handler(exc, context):
    """Return DRF errors as usual; never leak stack traces for unexpected errors."""
    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled API error")
        return Response({"detail": "An internal error occurred."}, status=500)
    return response
