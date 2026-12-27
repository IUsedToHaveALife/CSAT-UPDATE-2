from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('csat_v2', '0007_lessoncreation')]
    operations = [migrations.CreateModel(name='OrganizationCreation', fields=[
        ('request_id', models.UUIDField(primary_key=True, serialize=False)),
        ('organization', models.OneToOneField(to='judge.organization', on_delete=models.CASCADE)),
    ])]
