from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import FileViewSet, FileReferenceViewSet

router = DefaultRouter()
router.register(r'files', FileViewSet)
router.register(r'file-references', FileReferenceViewSet)

urlpatterns = [
    path('', include(router.urls)),
]